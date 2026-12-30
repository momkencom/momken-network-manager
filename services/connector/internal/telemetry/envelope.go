package telemetry

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"regexp"
	"strings"
	"time"
)

const (
	SchemaVersion = "1.0"
	MaxEnvelopeBytes = 64 * 1024
	MaxMetrics = 128
	MaxLabels = 16
	MaxLabelValueLength = 128
)

var (
	uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$`)
	metricNamePattern = regexp.MustCompile(`^[a-z][a-z0-9_.]{0,63}$`)
	labelKeyPattern = regexp.MustCompile(`^[a-z][a-z0-9_]{0,31}$`)
)

type Envelope struct {
	SchemaVersion string    `json:"schemaVersion"`
	ConnectorID   string    `json:"connectorId"`
	DeviceID      string    `json:"deviceId"`
	Sequence      uint64    `json:"sequence"`
	ObservedAt    time.Time `json:"observedAt"`
	Metrics       []Metric  `json:"metrics"`
}

type Metric struct {
	Name  string            `json:"name"`
	Kind  string            `json:"kind"`
	Value float64           `json:"value"`
	Unit  string            `json:"unit"`
	Labels map[string]string `json:"labels,omitempty"`
}

// Decode validates the versioned, bounded telemetry wire contract. Identity
// authorization and replay protection remain responsibilities of ingestion.
func Decode(data []byte) (Envelope, error) {
	if len(data) == 0 || len(data) > MaxEnvelopeBytes {
		return Envelope{}, errors.New("telemetry envelope size is invalid")
	}
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	var envelope Envelope
	if err := decoder.Decode(&envelope); err != nil {
		return Envelope{}, fmt.Errorf("decode telemetry envelope: %w", err)
	}
	var extra any
	if err := decoder.Decode(&extra); err != io.EOF {
		return Envelope{}, errors.New("telemetry envelope must contain one JSON value")
	}
	if err := envelope.Validate(); err != nil {
		return Envelope{}, err
	}
	return envelope, nil
}

func (e Envelope) Validate() error {
	if e.SchemaVersion != SchemaVersion {
		return fmt.Errorf("unsupported telemetry schema version %q", e.SchemaVersion)
	}
	if !uuidPattern.MatchString(e.ConnectorID) || !uuidPattern.MatchString(e.DeviceID) {
		return errors.New("connectorId and deviceId must be UUIDs")
	}
	if e.Sequence == 0 {
		return errors.New("sequence must be greater than zero")
	}
	if e.ObservedAt.IsZero() || e.ObservedAt.After(time.Now().UTC().Add(5*time.Minute)) {
		return errors.New("observedAt must be a valid timestamp no more than five minutes in the future")
	}
	if len(e.Metrics) == 0 || len(e.Metrics) > MaxMetrics {
		return fmt.Errorf("metrics count must be between 1 and %d", MaxMetrics)
	}
	for i, metric := range e.Metrics {
		if err := metric.Validate(); err != nil {
			return fmt.Errorf("metrics[%d]: %w", i, err)
		}
	}
	return nil
}

func (m Metric) Validate() error {
	if !metricNamePattern.MatchString(m.Name) {
		return errors.New("name is invalid")
	}
	if m.Kind != "gauge" && m.Kind != "counter" {
		return errors.New("kind must be gauge or counter")
	}
	if strings.TrimSpace(m.Unit) == "" || len(m.Unit) > 24 {
		return errors.New("unit is required and must be at most 24 characters")
	}
	if len(m.Labels) > MaxLabels {
		return fmt.Errorf("labels may contain at most %d entries", MaxLabels)
	}
	for key, value := range m.Labels {
		if !labelKeyPattern.MatchString(key) || len(value) == 0 || len(value) > MaxLabelValueLength {
			return errors.New("label key or value is invalid")
		}
	}
	return nil
}
