FROM python:3.12-slim
RUN pip install --no-cache-dir "fastapi>=0.115,<1" "uvicorn>=0.34,<1" "psycopg[binary]>=3.2,<4" "redis>=5,<7" "mcp==1.30.0"
WORKDIR /app
COPY dashboard_sessions.py actions.py gateway.py cradle.py cradle_host.py agent_summon.py tunnel.py monitor.py monitor.js boundaries.py boundaries.js inventory.py devices.js main.py guard.py index.html dashboard.js dashboard.css incidents.py ./
COPY brands.js controls.js interactions.js connection_history.py visuals.js family.js personal.py land.json map.js protection.py home.js activity.py delegation.py resources.py console.html console.css console.js ./
COPY sanctuary/ ./sanctuary/
COPY --from=cradle_src browser/ ./sanctuary/kit/browser/
COPY --from=cradle_src core/ ./sanctuary/kit/core/
COPY --from=cradle_src admin/ ./sanctuary/kit/admin/
# Bind only this module's fetch to the existing dashboard session.
RUN sed -i "1i import { roomRequest as fetch } from '../../room-request.js'" sanctuary/kit/admin/index.js
USER 10001
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
