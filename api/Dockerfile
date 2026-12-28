FROM python:3.12-slim
RUN pip install --no-cache-dir "fastapi>=0.115,<1" "uvicorn>=0.34,<1" "psycopg[binary]>=3.2,<4" "redis>=5,<7"
WORKDIR /app
COPY dashboard_sessions.py actions.py gateway.py adviser.js tunnel.py monitor.py monitor.js boundaries.py boundaries.js inventory.py devices.js main.py guard.py index.html dashboard.js dashboard.css incidents.py ./
USER 10001
COPY brands.js controls.js interactions.js connection_history.py visuals.js family.js personal.py land.json map.js protection.py home.js activity.py delegation.py resources.py console.html console.css console.js ./
COPY sanctuary/ ./sanctuary/
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
