FROM curlimages/curl:8.12.1 AS weights
WORKDIR /tmp
RUN curl --fail --location --retry 4 --retry-all-errors --connect-timeout 30 \
    https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf \
    -o model.gguf && echo '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e  model.gguf' | sha256sum -c -
FROM ghcr.io/ggml-org/llama.cpp:server
COPY --from=weights --chown=10001:10001 --chmod=0400 /tmp/model.gguf /app/qwen.gguf
USER 10001:10001
