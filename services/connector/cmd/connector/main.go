package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/momkencom/momken-network-manager/services/connector/internal/health"
	"github.com/momkencom/momken-network-manager/services/connector/internal/mqtt"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" { port = "8081" }
	server := &http.Server{Addr: ":" + port, Handler: health.Handler(), ReadHeaderTimeout: 5 * time.Second}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if os.Getenv("MQTT_BROKER_URL") != "" {
		cfg, err := mqtt.ConfigFromEnv()
		if err != nil { log.Fatalf("invalid MQTT configuration: %v", err) }
		go func() {
			if err := mqtt.Run(ctx, cfg); err != nil && !errors.Is(err, context.Canceled) {
				log.Printf("MQTT runtime stopped: %v", err)
			}
		}()
		log.Printf("outbound MQTT runtime enabled for connector %s", cfg.ConnectorID)
	} else {
		log.Printf("MQTT runtime disabled; health endpoint only")
	}

	go func() {
		log.Printf("connector health server listening on %s", server.Addr)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Printf("health server: %v", err)
			stop()
		}
	}()
	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil { log.Printf("connector shutdown: %v", err) }
}
