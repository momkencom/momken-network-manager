package telemetry

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func validEnvelope() Envelope {
	return Envelope{
		SchemaVersion: SchemaVersion,
		ConnectorID: "123e4567-e89b-42d3-a456-426614174000",
		DeviceID: "123e4567-e89b-42d3-a456-426614174001",
		Sequence: 1,
		ObservedAt: time.Now().UTC(),
		Metrics: []Metric{{Name:"system.cpu.utilization",Kind:"gauge",Value:0.42,Unit:"ratio"}},
	}
}

func TestDecodeAcceptsValidEnvelope(t *testing.T) {
	input, err := json.Marshal(validEnvelope())
	if err != nil { t.Fatal(err) }
	got, err := Decode(input)
	if err != nil { t.Fatalf("Decode() error = %v", err) }
	if got.DeviceID != validEnvelope().DeviceID || got.Sequence != 1 { t.Fatalf("unexpected envelope: %+v", got) }
}

func TestDecodeRejectsUnknownFields(t *testing.T) {
	input := strings.Replace(string(mustJSON(t, validEnvelope())), `"sequence":1`, `"sequence":1,"tenantId":"forged"`, 1)
	if _, err := Decode([]byte(input)); err == nil { t.Fatal("expected unknown field rejection") }
}

func TestDecodeRejectsOversizedEnvelope(t *testing.T) {
	if _, err := Decode(make([]byte, MaxEnvelopeBytes+1)); err == nil { t.Fatal("expected size rejection") }
}

func TestValidateRejectsInvalidIdentityAndSequence(t *testing.T) {
	e := validEnvelope()
	e.ConnectorID = "not-a-uuid"
	if err := e.Validate(); err == nil { t.Fatal("expected invalid connector identity rejection") }
	e = validEnvelope()
	e.Sequence = 0
	if err := e.Validate(); err == nil { t.Fatal("expected zero sequence rejection") }
}

func TestValidateRejectsFutureTimestamp(t *testing.T) {
	e := validEnvelope()
	e.ObservedAt = time.Now().Add(6*time.Minute)
	if err := e.Validate(); err == nil { t.Fatal("expected future timestamp rejection") }
}

func TestValidateRejectsMetricAndLabelAbuse(t *testing.T) {
	e := validEnvelope()
	e.Metrics[0].Kind = "command"
	if err := e.Validate(); err == nil { t.Fatal("expected unsupported metric kind rejection") }
	e = validEnvelope()
	e.Metrics[0].Labels = map[string]string{"invalid/key":"value"}
	if err := e.Validate(); err == nil { t.Fatal("expected invalid label rejection") }
}

func TestDecodeRejectsTrailingJSON(t *testing.T) {
	input := append(mustJSON(t, validEnvelope()), []byte(` {}`)...)
	if _, err := Decode(input); err == nil { t.Fatal("expected trailing JSON rejection") }
}

func mustJSON(t *testing.T, value any) []byte {
	t.Helper()
	data, err := json.Marshal(value)
	if err != nil { t.Fatal(err) }
	return data
}
