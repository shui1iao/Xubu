FROM python:3.12-slim
ARG VERSION=dev
ARG REVISION=unknown
LABEL org.opencontainers.image.title="Xubu 续簿" \
      org.opencontainers.image.description="自托管的订阅与续费账本：到期提醒、支出统计、银行卡包、Telegram 提醒" \
      org.opencontainers.image.source="https://github.com/shui1iao/Xubu" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}"
WORKDIR /app
RUN groupadd -g 10001 xubu && useradd -u 10001 -g xubu -M xubu && install -d -m 0700 -o xubu -g xubu /app/data
RUN pip install --no-cache-dir --only-binary=:all: Pillow==13.0.0 webauthn==3.0.1
COPY config.py core.py server.py worker.py telegram_settings.py exchange_rates.py passkeys.py backup_service.py ./
COPY static ./static
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DB_PATH=/app/data/renewals.sqlite XUBU_VERSION=${VERSION}
USER 10001:10001
EXPOSE 8080
CMD ["python", "server.py"]
