import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateConnectorCsr, validateIssuedConnectorCertificate, validateTrustRootPem } from "./certificate-validation";

describe("connector certificate validation", () => {
  const connectorId = "connector-1";
  let directory: string;
  let rootPem: string;
  let otherRootPem: string;
  let csr: string;
  let otherCsr: string;
  let wrongCnCsr: string;
  let validLeaf: string;
  let wrongSanLeaf: string;
  let serverAuthLeaf: string;
  let noDigitalSignatureLeaf: string;
  let wrongCnLeaf: string;

  const run = (args: string[]) => execFileSync("openssl", args, { cwd: directory, stdio: "pipe" });
  const sign = (name: string, extensions: string, requestFile = "request.csr") => {
    writeFileSync(join(directory, "extensions.cnf"), extensions);
    run(["x509", "-req", "-in", requestFile, "-CA", "root.crt", "-CAkey", "root.key",
      "-CAcreateserial", "-out", name, "-days", "1", "-extfile", "extensions.cnf"]);
    return readFileSync(join(directory, name), "utf8");
  };

  beforeAll(() => {
    directory = mkdtempSync(join(tmpdir(), "mnm-cert-test-"));
    run(["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "root.key", "-out", "root.crt",
      "-days", "2", "-subj", "/CN=MNM Test Root",
      "-addext", "basicConstraints=critical,CA:TRUE",
      "-addext", "keyUsage=critical,keyCertSign,cRLSign"]);
    rootPem = readFileSync(join(directory, "root.crt"), "utf8");
    run(["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "other-root.key", "-out", "other-root.crt",
      "-days", "2", "-subj", "/CN=Untrusted Root",
      "-addext", "basicConstraints=critical,CA:TRUE",
      "-addext", "keyUsage=critical,keyCertSign,cRLSign"]);
    otherRootPem = readFileSync(join(directory, "other-root.crt"), "utf8");

    run(["req", "-newkey", "rsa:2048", "-nodes", "-keyout", "connector.key", "-out", "request.csr",
      "-subj", \`/CN=\${connectorId}\`]);
    run(["req", "-newkey", "rsa:2048", "-nodes", "-keyout", "other.key", "-out", "other.csr",
      "-subj", \`/CN=\${connectorId}\`]);
    run(["req", "-newkey", "rsa:2048", "-nodes", "-keyout", "wrong-cn.key", "-out", "wrong-cn.csr",
      "-subj", "/CN=wrong-connector"]);
    csr = readFileSync(join(directory, "request.csr"), "utf8");
    otherCsr = readFileSync(join(directory, "other.csr"), "utf8");
    wrongCnCsr = readFileSync(join(directory, "wrong-cn.csr"), "utf8");

    const extensions = [
      "basicConstraints=critical,CA:FALSE",
      "keyUsage=critical,digitalSignature",
      "extendedKeyUsage=clientAuth",
      \`subjectAltName=URI:spiffe://mnm/connectors/\${connectorId}\`
    ].join("\\n");
    validLeaf = sign("valid.crt", extensions);
    wrongSanLeaf = sign("wrong-san.crt", extensions.replace(connectorId, "another-connector"));
    serverAuthLeaf = sign("server-auth.crt", extensions.replace("clientAuth", "serverAuth"));
    noDigitalSignatureLeaf = sign("no-digital-signature.crt", extensions.replace("digitalSignature", "keyEncipherment"));
    wrongCnLeaf = sign("wrong-cn.crt", extensions, "wrong-cn.csr");
  });

  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  async function validate(certificatePem: string, csrPem = csr, trustedRoot = rootPem) {
    const csrPublicKeyDerBase64 = await validateConnectorCsr(csrPem);
    return validateIssuedConnectorCertificate({
      csrPublicKeyDerBase64,
      certificatePem,
      issuingCaPem: rootPem,
      caChainPem: [],
      rootCaPem: trustedRoot,
      connectorId
    });
  }

  it("accepts a trusted client certificate with exact identity and CSR key", async () => {
    expect(() => validateTrustRootPem(rootPem)).not.toThrow();
    const certificate = await validate(validLeaf);
    expect(certificate.subject).toBe(\`CN=\${connectorId}\`);
  });

  it("rejects malformed or self-signature-invalid PKCS#10 requests", async () => {
    await expect(validateConnectorCsr("-----BEGIN CERTIFICATE REQUEST-----\\ninvalid\\n-----END CERTIFICATE REQUEST-----"))
      .rejects.toThrow();
  });

  it("rejects a certificate whose public key differs from the submitted CSR", async () => {
    await expect(validate(validLeaf, otherCsr)).rejects.toThrow();
  });

  it("rejects a certificate with a different common name", async () => {
    await expect(validate(wrongCnLeaf, wrongCnCsr)).rejects.toThrow();
  });

  it("rejects a certificate with a different SPIFFE URI SAN", async () => {
    await expect(validate(wrongSanLeaf)).rejects.toThrow();
  });

  it("rejects a server-auth-only certificate", async () => {
    await expect(validate(serverAuthLeaf)).rejects.toThrow();
  });

  it("rejects a certificate without digitalSignature key usage", async () => {
    await expect(validate(noDigitalSignatureLeaf)).rejects.toThrow();
  });

  it("rejects a certificate signed by a CA outside the configured trust root", async () => {
    expect(() => validateTrustRootPem(otherRootPem)).not.toThrow();
    await expect(validate(validLeaf, csr, otherRootPem)).rejects.toThrow();
  });

  it("rejects a non-self-signed or non-CA trust anchor", async () => {
    expect(() => validateTrustRootPem(validLeaf)).toThrow();
  });
});
