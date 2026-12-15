FROM node:22-bookworm-slim AS web
WORKDIR /source
COPY www ./www
COPY tools/build-beta.mjs tools/build-standalone.mjs ./tools/
RUN node tools/build-beta.mjs

FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    MIDAD_DATA_DIR=/data MIDAD_VOICE_CACHE=/data/speech-cache \
    MIDAD_DEPLOYMENT=server MIDAD_OCR_DEVICE=cpu
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr tesseract-ocr-ara tesseract-ocr-eng libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 10001 --create-home midad \
    && mkdir /data && chown midad:midad /data
WORKDIR /app
COPY voice_service/requirements-server.txt ./voice_service/requirements-server.txt
RUN pip install --no-cache-dir -r voice_service/requirements-server.txt
COPY voice_service ./voice_service
COPY prototype/corpus.json prototype/room-report.json ./prototype/
COPY reading-room ./reading-room
COPY --from=web /source/www ./www
USER midad
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/healthz',timeout=3)"
CMD ["python","-m","uvicorn","voice_service.app:app","--host","0.0.0.0","--port","8000","--workers","1","--proxy-headers","--forwarded-allow-ips=*","--timeout-graceful-shutdown","120"]
