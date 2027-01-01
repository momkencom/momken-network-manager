import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { X509Certificate } from "node:crypto";

const execFile = promisify(execFileCallback);
const OPENSSL_TIMEOUT_MS = 5_000;
const OPENSSL_MAX_BUFFER = 64 * 1024;

async function withCertificateDirectory<T>(run: (directory: string) => Promise<T>): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), "mnm-pki-"));
  try {
    return await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function openssl(args: string[], directory: string) {
  return execFile("openssl", args, {
    cwd: directory,
    timeout: OPENSSL_TIMEOUT_MS,
    maxBuffer: OPENSSL_MAX_BUFFER,
    windowsHide: true
  });
}

function pemCertificates(value: string): string[] {
  return value.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
}

export async function validateConnectorCsr(csr: string): Promise<string> {
  return withCertificateDirectory(async directory => {
    const csrPath = join(directory, "request.pem");
    const publicKeyPath = join(directory, "request-public.pem");
    const derPath = join(directory, "request-public.der");
    await writeFile(csrPath, csr, { mode: 0o600 });
    await openssl(["req", "-in", csrPath, "-verify", "-noout"], directory);
    await openssl(["req", "-in", csrPath, "-pubkey", "-noout", "-out", publicKeyPath], directory);
    await openssl(["pkey", "-pubin", "-in", publicKeyPath, "-outform", "DER", "-out", derPath], directory);
    return (await readFile(derPath)).toString("base64");
  });
}

export function validateTrustRootPem(pem: string): void {
  const certificates = pemCertificates(pem);
  if (certificates.length !== 1) throw new Error("Exactly one trust root certificate is required");
  const root = new X509Certificate(certificates[0]!);
  if (!root.ca || root.subject !== root.issuer || !root.verify(root.publicKey)) {
    throw new Error("Configured trust root must be a self-signed CA certificate");
  }
}

export interface ConnectorCertificateValidationInput {
  csrPublicKeyDerBase64: string;
  certificatePem: string;
  issuingCaPem: string;
  caChainPem: string[];
  rootCaPem: string;
  connectorId: string;
}

export async function validateIssuedConnectorCertificate(input: ConnectorCertificateValidationInput): Promise<X509Certificate> {
  return withCertificateDirectory(async directory => {
    const leafPath = join(directory, "leaf.pem");
    const chainPath = join(directory, "chain.pem");
    const rootPath = join(directory, "root.pem");
    const leafPublicPath = join(directory, "leaf-public.pem");
    const leafDerPath = join(directory, "leaf-public.der");
    const csrDerPath = join(directory, "request-public.der");

    const issuers = [input.issuingCaPem, ...input.caChainPem].flatMap(pemCertificates);
    if (!issuers.length || !pemCertificates(input.certificatePem).length ||
        !pemCertificates(input.rootCaPem).length) {
      throw new Error("Incomplete PEM certificate chain");
    }
    const uniqueIssuers = [...new Map(issuers.map(pem => {
      const cert = new X509Certificate(pem);
      return [cert.fingerprint256, pem] as const;
    })).values()];

    await writeFile(leafPath, input.certificatePem, { mode: 0o600 });
    await writeFile(chainPath, uniqueIssuers.join("\n"), { mode: 0o600 });
    await writeFile(rootPath, input.rootCaPem, { mode: 0o600 });
    await writeFile(csrDerPath, Buffer.from(input.csrPublicKeyDerBase64, "base64"), { mode: 0o600 });

    const leaf = new X509Certificate(input.certificatePem);
    const root = new X509Certificate(input.rootCaPem);
    const now = Date.now();
    if (!root.ca || leaf.ca || Date.parse(leaf.validFrom) > now || Date.parse(leaf.validTo) <= now) {
      throw new Error("Certificate CA constraints or validity are invalid");
    }
    if (leaf.subject !== `CN=${input.connectorId}`) {
      throw new Error("Certificate common name does not match connector identity");
    }
    const expectedUri = `URI:spiffe://mnm/connectors/${input.connectorId}`;
    const sanEntries = (leaf.subjectAltName ?? "").split(",").map(entry => entry.trim());
    if (!sanEntries.includes(expectedUri)) {
      throw new Error("Certificate URI SAN does not match connector identity");
    }

    await openssl(["x509", "-in", leafPath, "-pubkey", "-noout", "-out", leafPublicPath], directory);
    await openssl(["pkey", "-pubin", "-in", leafPublicPath, "-outform", "DER", "-out", leafDerPath], directory);
    const [leafDer, csrDer] = await Promise.all([readFile(leafDerPath), readFile(csrDerPath)]);
    if (!leafDer.equals(csrDer)) {
      throw new Error("Issued certificate public key does not match the submitted CSR");
    }

    const verify = await openssl([
      "verify", "-purpose", "sslclient", "-CAfile", rootPath,
      "-untrusted", chainPath, leafPath
    ], directory);
    if (!verify.stdout.includes(": OK")) {
      throw new Error("Certificate chain verification failed");
    }

    const extensions = await openssl(["x509", "-in", leafPath, "-noout", "-text"], directory);
    if (!/TLS Web Client Authentication/.test(extensions.stdout) ||
        !extensions.stdout.includes("Digital Signature")) {
      throw new Error("Certificate must permit TLS client authentication and digital signatures");
    }
    return leaf;
  });
}
