# `openpersona serve` for user memory (optional, compose profile "memory").
# Memory stays disabled for real users until OpenPersona supports scope
# deletion (TECHNICAL_SPEC §5).
FROM golang:1.27-alpine AS build
# Same version as go.mod.
ARG VERSION=v0.1.1
RUN CGO_ENABLED=0 GOBIN=/out go install go.vicoworks.com/open-persona/cmd/openpersona@${VERSION}

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/openpersona /openpersona
VOLUME /data
EXPOSE 8090
ENTRYPOINT ["/openpersona", "serve", "-addr", ":8090", "-db", "/data/mem.db"]
