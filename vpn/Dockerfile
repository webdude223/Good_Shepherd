FROM golang:1.24-alpine AS build
WORKDIR /src
COPY go.mod go.sum main.go ./
RUN go mod tidy && go mod verify && gofmt -w main.go && CGO_ENABLED=0 go build -trimpath -o /probe . && mkdir -p /exchange/out && chown 10001:10001 /exchange/out
FROM scratch
COPY --from=build /probe /probe
COPY --from=build --chown=10001:10001 /exchange /exchange
USER 10001:10001
ENTRYPOINT ["/probe"]
