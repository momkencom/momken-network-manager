import { Injectable, ServiceUnavailableException, BadGatewayException } from "@nestjs/common";

export interface IssuedConnectorCertificate {
  certificate: string;
  issuingCa: string;
  caChain: string[];
  serialNumber: string;
  expiration: number;
}

@Injectable()
export class CertificateAuthorityService {
  async issueConnectorCertificate(connectorId: string, csr: string): Promise<IssuedConnectorCertificate> {
    const address = process.env.VAULT_ADDR;
    const token = process.env.VAULT_TOKEN;
    const mount = process.env.VAULT_PKI_MOUNT ?? "pki";
    const role = process.env.VAULT_PKI_ROLE ?? "mnm-connectors";
    if (!address || !token) {
      throw new ServiceUnavailableException("Connector certificate authority is not configured");
    }
    if (!/^https:\/\//i.test(address) && process.env.NODE_ENV === "production") {
      throw new ServiceUnavailableException("Vault must use HTTPS in production");
    }
    if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(mount) || !/^[a-zA-Z0-9_-]+$/.test(role)) {
      throw new ServiceUnavailableException("Invalid PKI mount or role configuration");
    }
    if (Buffer.byteLength(csr, "utf8") > 16_384 ||
        !/^-----BEGIN (?:NEW )?CERTIFICATE REQUEST-----[\s\S]+-----END (?:NEW )?CERTIFICATE REQUEST-----\s*$/.test(csr)) {
      throw new BadGatewayException("A valid PEM-encoded PKCS#10 CSR is required");
    }

    const ttl = process.env.CONNECTOR_CERT_TTL ?? "720h";
    if (!/^([1-9]\d{0,3})(h|m|s|d)$/.test(ttl)) {
      throw new ServiceUnavailableException("Invalid connector certificate TTL configuration");
    }

    const url = new URL(`/v1/${mount}/sign/${role}`, address);
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-vault-token": token },
        body: JSON.stringify({
          csr,
          common_name: connectorId,
          uri_sans: `spiffe://mnm/connectors/${connectorId}`,
          ttl
        }),
        signal: AbortSignal.timeout(10_000)
      });
    } catch {
      throw new ServiceUnavailableException("Certificate authority is unavailable");
    }
    if (!response.ok) {
      throw new ServiceUnavailableException("Certificate authority rejected the signing request");
    }

    let payload: any;
    try { payload = await response.json(); } catch {
      throw new BadGatewayException("Certificate authority returned invalid JSON");
    }
    const data = payload?.data;
    if (
      typeof data?.certificate !== "string" ||
      !data.certificate.includes("-----BEGIN CERTIFICATE-----") ||
      typeof data?.serial_number !== "string" ||
      typeof data?.expiration !== "number"
    ) {
      throw new BadGatewayException("Certificate authority response is missing required certificate metadata");
    }
    return {
      certificate: data.certificate,
      issuingCa: typeof data.issuing_ca === "string" ? data.issuing_ca : "",
      caChain: Array.isArray(data.ca_chain) ? data.ca_chain.filter((item: unknown): item is string => typeof item === "string") : [],
      serialNumber: data.serial_number,
      expiration: data.expiration
    };
  }
}
