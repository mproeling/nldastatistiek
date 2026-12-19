#!/bin/bash

# Start Ollama server with host binding to 0.0.0.0
# This allows Docker containers and other machines to access it

OLLAMA_PID=$(pgrep -f "ollama serve" | head -1)

if [ -n "$OLLAMA_PID" ]; then
    echo "Stopping existing Ollama process (PID: $OLLAMA_PID)..."
    kill "$OLLAMA_PID" 2>/dev/null
    sleep 2
fi

echo "Starting Ollama on 0.0.0.0:11434..."
export OLLAMA_HOST=0.0.0.0:11434
ollama serve &

sleep 2

if pgrep -f "ollama serve" > /dev/null; then
    echo "Ollama started successfully!"
    echo "Accessible at:"
    echo "  - http://127.0.0.1:11434 (local)"
    echo "  - http://0.0.0.0:11434 (network)"
else
    echo "Failed to start Ollama"
    exit 1
fi
