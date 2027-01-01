package mqtt

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"os"
	"path/filepath"
	"math/big"
	"net/url"
	"testing"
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
	template := &x509.Certificate{SerialNumber:big.NewInt(1), Subject:pkix.Name{CommonName:"c-123"}, URIs:[]*url.URL{spiffe}, NotBefore:time.Now().Add(-time.Minute), NotAfter:time.Now().Add(time.Hour), KeyUsage:x509.KeyUsageDigitalSignature, ExtKeyUsage:[]x509.ExtKeyUsage{x509.ExtKeyUsageClientAuth}}
	der, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	if err != nil { t.Fatal(err) }
	cert, err := x509.ParseCertificate(der)
	if err != nil { t.Fatal(err) }
	if err := verifyConnectorCertificate(cert, "c-123"); err != nil { t.Fatalf("valid identity rejected: %v", err) }
	if err := verifyConnectorCertificate(cert, "other"); err == nil { t.Fatal("mismatched connector ID accepted") }
	wrongUsage := *cert
	wrongUsage.ExtKeyUsage = []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}
	if err := verifyConnectorCertificate(&wrongUsage, "c-123"); err == nil { t.Fatal("server-only certificate accepted for client authentication") }
	expired := *cert
	expired.NotAfter = time.Now().Add(-time.Minute)
	if err := verifyConnectorCertificate(&expired, "c-123"); err == nil { t.Fatal("expired connector certificate accepted") }
}

func TestTLSConfigRequiresClientCertificateSignedByConfiguredCA(t *testing.T) {
 now := time.Now()
 caKey, err := rsa.GenerateKey(rand.Reader, 2048)
 if err != nil { t.Fatal(err) }
 caTemplate := &x509.Certificate{SerialNumber:big.NewInt(10), Subject:pkix.Name{CommonName:"MNM Test CA"}, NotBefore:now.Add(-time.Minute), NotAfter:now.Add(time.Hour), IsCA:true, BasicConstraintsValid:true, KeyUsage:x509.KeyUsageCertSign | x509.KeyUsageCRLSign}
 caDER, err := x509.CreateCertificate(rand.Reader, caTemplate, caTemplate, &caKey.PublicKey, caKey)
 if err != nil { t.Fatal(err) }
 caCert, err := x509.ParseCertificate(caDER)
 if err != nil { t.Fatal(err) }

 clientKey, err := rsa.GenerateKey(rand.Reader, 2048)
 if err != nil { t.Fatal(err) }
 spiffe, _ := url.Parse("spiffe://mnm/connectors/c-123")
 clientTemplate := &x509.Certificate{SerialNumber:big.NewInt(11), Subject:pkix.Name{CommonName:"c-123"}, URIs:[]*url.URL{spiffe}, NotBefore:now.Add(-time.Minute), NotAfter:now.Add(time.Hour), KeyUsage:x509.KeyUsageDigitalSignature, ExtKeyUsage:[]x509.ExtKeyUsage{x509.ExtKeyUsageClientAuth}}
 clientDER, err := x509.CreateCertificate(rand.Reader, clientTemplate, caCert, &clientKey.PublicKey, caKey)
 if err != nil { t.Fatal(err) }
 dir := t.TempDir()
 caPath, certPath, keyPath := filepath.Join(dir,"ca.pem"), filepath.Join(dir,"client.pem"), filepath.Join(dir,"client-key.pem")
 write := func(path string, block *pem.Block) { t.Helper(); if err := os.WriteFile(path,pem.EncodeToMemory(block),0600); err != nil { t.Fatal(err) } }
 write(caPath,&pem.Block{Type:"CERTIFICATE",Bytes:caDER})
 write(certPath,&pem.Block{Type:"CERTIFICATE",Bytes:clientDER})
 keyDER := x509.MarshalPKCS1PrivateKey(clientKey)
 write(keyPath,&pem.Block{Type:"RSA PRIVATE KEY",Bytes:keyDER})
 config := Config{BrokerURL:"mqtts://broker.example:8883",ConnectorID:"c-123",CAFile:caPath,CertFile:certPath,KeyFile:keyPath}
 tlsSettings, err := tlsConfig(config)
 if err != nil { t.Fatalf("trusted client certificate rejected: %v",err) }
 if tlsSettings.RootCAs != nil { t.Fatal("client issuer CA must not implicitly replace system broker trust roots") }
 config.BrokerCAFile = caPath
 tlsSettings, err = tlsConfig(config)
 if err != nil { t.Fatalf("separate broker CA rejected: %v",err) }
 if tlsSettings.RootCAs == nil { t.Fatal("configured broker CA was not loaded") }

 rogueKey, err := rsa.GenerateKey(rand.Reader,2048)
 if err != nil { t.Fatal(err) }
 rogueDER, err := x509.CreateCertificate(rand.Reader,&x509.Certificate{SerialNumber:big.NewInt(12),Subject:pkix.Name{CommonName:"Rogue CA"},NotBefore:now.Add(-time.Minute),NotAfter:now.Add(time.Hour),IsCA:true,BasicConstraintsValid:true,KeyUsage:x509.KeyUsageCertSign},&x509.Certificate{SerialNumber:big.NewInt(12),Subject:pkix.Name{CommonName:"Rogue CA"},NotBefore:now.Add(-time.Minute),NotAfter:now.Add(time.Hour),IsCA:true,BasicConstraintsValid:true,KeyUsage:x509.KeyUsageCertSign},&rogueKey.PublicKey,rogueKey)
 if err != nil { t.Fatal(err) }
 roguePath := filepath.Join(dir,"rogue-ca.pem")
 write(roguePath,&pem.Block{Type:"CERTIFICATE",Bytes:rogueDER})
 config.CAFile = roguePath
 if _, err := tlsConfig(config); err == nil { t.Fatal("client certificate signed by an untrusted CA was accepted") }
}
