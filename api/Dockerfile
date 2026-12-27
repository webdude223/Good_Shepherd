FROM python:3.12-slim
RUN pip install --no-cache-dir "fastapi>=0.115,<1" "uvicorn>=0.34,<1" "psycopg[binary]>=3.2,<4" "redis>=5,<7"
WORKDIR /app
COPY actions.py gateway.py adviser.js tunnel.py monitor.py monitor.js boundaries.py boundaries.js inventory.py devices.js main.py guard.py index.html dashboard.js dashboard.css ./
USER 10001
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
