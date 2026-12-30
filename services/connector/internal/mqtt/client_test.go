package mqtt

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"crypto/x509/pkix"
	"math/big"
	"net/url"
	"testing"
	"crypto/tls"
	"time"
)

func validConfig() Config {
	return Config{BrokerURL:"mqtts://broker.example:8883", ConnectorID:"c-123", CAFile:"ca.pem", CertFile:"client.pem", KeyFile:"client-key.pem", HeartbeatInterval:30*time.Second, MinReconnectDelay:time.Second, MaxReconnectDelay:time.Minute}
}

func TestConfigRejectsNonTLSBroker(t *testing.T) {
	c := validConfig()
	c.BrokerURL = "tcp://broker.example:1883"
	if err := c.Validate(); err == nil { t.Fatal("expected non-TLS broker URL to be rejected") }
}

func TestConfigRejectsTopicInjection(t *testing.T) {
	c := validConfig()
	c.ConnectorID = "tenant/other"
	if err := c.Validate(); err == nil { t.Fatal("expected connector topic injection to be rejected") }
}

func TestTopicAllowListIsConnectorScoped(t *testing.T) {
	got, err := topic("c-123", "telemetry/heartbeat")
	if err != nil || got != "mnm/connectors/c-123/telemetry/heartbeat" { t.Fatalf("topic = %q, err = %v", got, err) }
	if _, err := topic("c-123", "commands/#"); err == nil { t.Fatal("command subscription must remain disabled") }
}

func TestVerifyConnectorIdentityRequiresCNAndSPIFFEURI(t *testing.T) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil { t.Fatal(err) }
	spiffe, _ := url.Parse("spiffe://mnm/connectors/c-123")
	template := &x509.Certificate{SerialNumber:big.NewInt(1), Subject:pkix.Name{CommonName:"c-123"}, URIs:[]*url.URL{spiffe}, NotBefore:time.Now().Add(-time.Minute), NotAfter:time.Now().Add(time.Hour), KeyUsage:x509.KeyUsageDigitalSignature}
	der, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	if err != nil { t.Fatal(err) }
	cert, err := x509.ParseCertificate(der)
	if err != nil { t.Fatal(err) }
	if err := verifyConnectorIdentity(structTLSState(cert), "c-123"); err != nil { t.Fatalf("valid identity rejected: %v", err) }
	if err := verifyConnectorIdentity(structTLSState(cert), "other"); err == nil { t.Fatal("mismatched connector ID accepted") }
}

// Keep the test independent from network setup while exercising the same
// peer-certificate identity check used after a successful TLS handshake.
func structTLSState(cert *x509.Certificate) tls.ConnectionState {
	return tls.ConnectionState{PeerCertificates:[]*x509.Certificate{cert}}
}
