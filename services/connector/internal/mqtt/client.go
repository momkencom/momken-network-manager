package mqtt

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand"
	"net"
	"net/url"
	"os"
	"strings"
	"time"
)

const (
	protocolName = "MQTT"
	protocolLevel = byte(4)
	keepAliveSeconds = uint16(60)
)

type Config struct {
	BrokerURL string
	ConnectorID string
	CAFile string
	BrokerCAFile string
	CertFile string
	KeyFile string
	HeartbeatInterval time.Duration
	MinReconnectDelay time.Duration
	MaxReconnectDelay time.Duration
	OnState func(string)
}

func (c Config) Validate() error {
	u, err := url.Parse(c.BrokerURL)
	if err != nil || u.Scheme != "mqtts" || u.Hostname() == "" || u.Port() == "" {
		return errors.New("MQTT broker URL must be mqtts://host:port")
	}
	if strings.TrimSpace(c.ConnectorID) == "" || strings.ContainsAny(c.ConnectorID, "/+# ") {
		return errors.New("connector ID is required and must be a single topic segment")
	}
	if c.CAFile == "" || c.CertFile == "" || c.KeyFile == "" {
		return errors.New("MQTT CA, client certificate, and private key files are required")
	}
	if c.HeartbeatInterval <= 0 || c.MinReconnectDelay <= 0 || c.MaxReconnectDelay < c.MinReconnectDelay {
		return errors.New("invalid MQTT heartbeat or reconnect intervals")
	}
	return nil
}

func ConfigFromEnv() (Config, error) {
	c := Config{
		BrokerURL: os.Getenv("MQTT_BROKER_URL"),
		ConnectorID: os.Getenv("MQTT_CONNECTOR_ID"),
		CAFile: os.Getenv("MQTT_CA_FILE"),
		BrokerCAFile: os.Getenv("MQTT_SERVER_CA_FILE"),
		CertFile: os.Getenv("MQTT_CERT_FILE"),
		KeyFile: os.Getenv("MQTT_KEY_FILE"),
		HeartbeatInterval: 30 * time.Second,
		MinReconnectDelay: time.Second,
		MaxReconnectDelay: 60 * time.Second,
	}
	if err := c.Validate(); err != nil { return Config{}, err }
	return c, nil
}

func topic(connectorID, suffix string) (string, error) {
	if connectorID == "" || strings.ContainsAny(connectorID, "/+# ") {
		return "", errors.New("invalid connector ID")
	}
	switch suffix {
	case "status", "telemetry/heartbeat":
		return "mnm/connectors/" + connectorID + "/" + suffix, nil
	default:
		return "", errors.New("topic is not allow-listed")
	}
}

func tlsConfig(c Config) (*tls.Config, error) {
	pem, err := os.ReadFile(c.CAFile)
	if err != nil { return nil, fmt.Errorf("read connector issuer CA: %w", err) }
	roots := x509.NewCertPool()
	if !roots.AppendCertsFromPEM(pem) { return nil, errors.New("connector issuer CA file contains no valid certificates") }
	cert, err := tls.LoadX509KeyPair(c.CertFile, c.KeyFile)
	if err != nil { return nil, fmt.Errorf("load connector certificate: %w", err) }
	leaf, err := x509.ParseCertificate(cert.Certificate[0])
	if err != nil { return nil, fmt.Errorf("parse connector certificate: %w", err) }
	if err := verifyConnectorCertificate(leaf, c.ConnectorID); err != nil { return nil, err }
	if _, err := leaf.Verify(x509.VerifyOptions{Roots: roots, KeyUsages: []x509.ExtKeyUsage{x509.ExtKeyUsageClientAuth}}); err != nil {
		return nil, fmt.Errorf("connector certificate is not trusted by configured CA: %w", err)
	}
	var brokerRoots *x509.CertPool
	if c.BrokerCAFile != "" {
		brokerPEM, err := os.ReadFile(c.BrokerCAFile)
		if err != nil { return nil, fmt.Errorf("read MQTT broker CA: %w", err) }
		brokerRoots = x509.NewCertPool()
		if !brokerRoots.AppendCertsFromPEM(brokerPEM) { return nil, errors.New("MQTT broker CA file contains no valid certificates") }
	}
	cert.Leaf = leaf
	broker, _ := url.Parse(c.BrokerURL)
	// nil RootCAs deliberately uses the operating system's public trust store.
	return &tls.Config{MinVersion: tls.VersionTLS12, ServerName: broker.Hostname(), RootCAs: brokerRoots, Certificates: []tls.Certificate{cert}}, nil
}

func verifyConnectorCertificate(cert *x509.Certificate, connectorID string) error {
	if cert == nil { return errors.New("connector certificate is missing") }
	now := time.Now()
	if now.Before(cert.NotBefore) || !now.Before(cert.NotAfter) { return errors.New("connector certificate is outside its validity period") }
	clientAuth := false
	for _, usage := range cert.ExtKeyUsage { if usage == x509.ExtKeyUsageClientAuth { clientAuth = true } }
	if !clientAuth { return errors.New("connector certificate is missing client authentication usage") }
	if cert.IsCA { return errors.New("connector leaf certificate must not be a CA") }
	if cert.KeyUsage&x509.KeyUsageDigitalSignature == 0 { return errors.New("connector certificate must allow digital signatures") }
	if cert.Subject.CommonName != connectorID { return errors.New("connector certificate CN does not match configured connector ID") }
	expected := "spiffe://mnm/connectors/" + connectorID
	for _, uri := range cert.URIs { if uri.String() == expected { return nil } }
	return errors.New("connector certificate is missing the expected SPIFFE URI SAN")
}

// Run maintains an outbound-only MQTT/TLS session. It intentionally supports
// only status and heartbeat publishing; remote command execution is not enabled.
func Run(ctx context.Context, c Config) error {
	if err := c.Validate(); err != nil { return err }
	setState(c, "connecting")
	tc, err := tlsConfig(c)
	if err != nil { setState(c, "certificate_error"); return err }
	backoff := c.MinReconnectDelay
	for ctx.Err() == nil {
		err = runSession(ctx, c, tc)
		if ctx.Err() != nil { setState(c, "stopped"); return nil }
		setState(c, "disconnected")
		if err == nil { err = errors.New("MQTT session ended") }
		delay := jitter(backoff)
		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			setState(c, "stopped")
			return nil
		case <-timer.C:
			setState(c, "connecting")
		}
		if backoff < c.MaxReconnectDelay {
			backoff *= 2
			if backoff > c.MaxReconnectDelay { backoff = c.MaxReconnectDelay }
		}
	}
	return nil
}

func jitter(d time.Duration) time.Duration {
	// 80–120% jitter prevents synchronized reconnect storms across sites.
	factor := 0.8 + rand.Float64()*0.4
	return time.Duration(float64(d) * factor)
}

func runSession(ctx context.Context, c Config, tc *tls.Config) error {
	u, _ := url.Parse(c.BrokerURL)
	dialer := &net.Dialer{Timeout: 10 * time.Second, KeepAlive: 30 * time.Second}
	raw, err := dialer.DialContext(ctx, "tcp", u.Host)
	if err != nil { return fmt.Errorf("dial MQTT broker: %w", err) }
	conn := tls.Client(raw, tc.Clone())
	defer conn.Close()
	if err := conn.HandshakeContext(ctx); err != nil { return fmt.Errorf("MQTT TLS handshake: %w", err) }
	// The connector's own certificate identity was validated while loading the key pair.
	// TLS independently verifies the broker certificate against the configured CA.
	if err := writePacket(conn, 0x10, connectPayload(c.ConnectorID)); err != nil { return err }
	kind, body, err := readPacket(conn)
	if err != nil { return fmt.Errorf("read MQTT CONNACK: %w", err) }
	if kind != 0x20 || len(body) != 2 || body[1] != 0 { return errors.New("MQTT broker rejected CONNECT") }

	setState(c, "online")
	readErrors := make(chan error, 1)
	go func() {
		for {
			kind, _, readErr := readPacket(conn)
			if readErr != nil { readErrors <- readErr; return }
			if kind != 0xD0 { readErrors <- fmt.Errorf("unexpected MQTT control packet 0x%x", kind); return }
		}
	}()
	ticker := time.NewTicker(c.HeartbeatInterval)
	defer ticker.Stop()
	ping := time.NewTicker(keepAliveSecondsDuration() / 2)
	defer ping.Stop()
	for {
		select {
		case <-ctx.Done():
			_ = writePacket(conn, 0xE0, nil)
			return nil
		case err := <-readErrors:
			return fmt.Errorf("MQTT connection lost: %w", err)
		case <-ticker.C:
			payload, _ := json.Marshal(map[string]any{"connectorId": c.ConnectorID, "status": "online", "observedAt": time.Now().UTC().Format(time.RFC3339Nano)})
			topicName, _ := topic(c.ConnectorID, "telemetry/heartbeat")
			if err := publish(conn, topicName, payload); err != nil { return err }
			statusTopic, _ := topic(c.ConnectorID, "status")
			if err := publish(conn, statusTopic, []byte("online")); err != nil { return err }
		case <-ping.C:
			if err := writePacket(conn, 0xC0, nil); err != nil { return err }
		}
	}
}

func setState(c Config, status string) { if c.OnState != nil { c.OnState(status) } }

func keepAliveSecondsDuration() time.Duration { return time.Duration(keepAliveSeconds) * time.Second }

func connectPayload(clientID string) []byte {
	p := appendUTF8(nil, protocolName)
	p = append(p, protocolLevel, 0x02) // clean session; no username/password.
	p = append(p, byte(keepAliveSeconds>>8), byte(keepAliveSeconds))
	return appendUTF8(p, clientID)
}

func publish(conn io.Writer, topicName string, payload []byte) error {
	p := appendUTF8(nil, topicName)
	p = append(p, payload...)
	return writePacket(conn, 0x30, p) // QoS 0, retain false.
}

func appendUTF8(dst []byte, value string) []byte {
	dst = append(dst, byte(len(value)>>8), byte(len(value)))
	return append(dst, value...)
}

func writePacket(w io.Writer, header byte, payload []byte) error {
	remaining := len(payload)
	packet := []byte{header}
	for {
		digit := byte(remaining % 128)
		remaining /= 128
		if remaining > 0 { digit |= 0x80 }
		packet = append(packet, digit)
		if remaining == 0 { break }
	}
	packet = append(packet, payload...)
	_, err := w.Write(packet)
	return err
}

func readPacket(r io.Reader) (byte, []byte, error) {
	var first [1]byte
	if _, err := io.ReadFull(r, first[:]); err != nil { return 0, nil, err }
	remaining, multiplier := 0, 1
	for i := 0; i < 4; i++ {
		var b [1]byte
		if _, err := io.ReadFull(r, b[:]); err != nil { return 0, nil, err }
		remaining += int(b[0]&127) * multiplier
		if b[0]&128 == 0 {
			body := make([]byte, remaining)
			_, err := io.ReadFull(r, body)
			return first[0] & 0xF0, body, err
		}
		multiplier *= 128
	}
	return 0, nil, errors.New("malformed MQTT remaining length")
}
