package health

import (
 "encoding/json"
 "net/http"
 "sync"
)

type State struct { mu sync.RWMutex; status string }
func NewState(initial string) *State { return &State{status: initial} }
func (s *State) Set(status string) { s.mu.Lock(); defer s.mu.Unlock(); s.status = status }
func (s *State) Get() string { s.mu.RLock(); defer s.mu.RUnlock(); return s.status }

func Handler(state *State) http.Handler {
 if state == nil { state = NewState("unknown") }
 mux := http.NewServeMux()
 mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
  writeJSON(w, http.StatusOK, map[string]string{"status":"ok","service":"mnm-connector"})
 })
 mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, _ *http.Request) {
  status := state.Get()
  code := http.StatusServiceUnavailable
  if status == "online" { code = http.StatusOK }
  writeJSON(w, code, map[string]string{"status":status,"service":"mnm-connector"})
 })
 return mux
}
func writeJSON(w http.ResponseWriter, status int, value any) {
 w.Header().Set("Content-Type","application/json")
 w.WriteHeader(status)
 _ = json.NewEncoder(w).Encode(value)
}
