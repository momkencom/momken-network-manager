import { BadGatewayException, ServiceUnavailableException } from "@nestjs/common";
import { CertificateAuthorityService } from "./certificate-authority.service";

describe("CertificateAuthorityService", () => {
  const originalEnv = process.env;
  const csr = "-----BEGIN CERTIFICATE REQUEST-----\nZmFrZS1jc3I=\n-----END CERTIFICATE REQUEST-----";
  let service: CertificateAuthorityService;

  beforeEach(() => {
    process.env = { ...originalEnv, VAULT_ADDR: "https://vault.example.test", VAULT_TOKEN: "test-token",
      VAULT_PKI_MOUNT: "pki", VAULT_PKI_ROLE: "mnm-connectors", CONNECTOR_CERT_TTL: "720h", NODE_ENV: "test" };
    service = new CertificateAuthorityService();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: {
        certificate: "-----BEGIN CERTIFICATE-----\nZmFrZQ==\n-----END CERTIFICATE-----",
        issuing_ca: "-----BEGIN CERTIFICATE-----\nY2E=\n-----END CERTIFICATE-----",
        ca_chain: [], serial_number: "01:02:03", expiration: 1893456000
      }})
    }) as jest.Mock;
  });

  afterAll(() => { process.env = originalEnv; });

  it("asks Vault to issue a connector-bound SPIFFE identity without handling the private key", async () => {
    const result = await service.issueConnectorCertificate("connector-123", csr);
    expect(result.serialNumber).toBe("01:02:03");
    expect(global.fetch).toHaveBeenCalledWith(
      new URL("https://vault.example.test/v1/pki/sign/mnm-connectors"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "x-vault-token": "test-token" }),
        body: expect.stringContaining('"common_name":"connector-123"')
      })
    );
    expect(JSON.stringify((global.fetch as jest.Mock).mock.calls)).not.toContain("PRIVATE KEY");
  });

  it("fails closed when Vault is not configured", async () => {
    delete process.env.VAULT_TOKEN;
    await expect(service.issueConnectorCertificate("connector-123", csr)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("rejects malformed CSR before contacting Vault", async () => {
    await expect(service.issueConnectorCertificate("connector-123", "not a csr")).rejects.toBeInstanceOf(BadGatewayException);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("does not expose Vault response or token in upstream failures", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403 }) as jest.Mock;
    await expect(service.issueConnectorCertificate("connector-123", csr)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
