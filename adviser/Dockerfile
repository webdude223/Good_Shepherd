FROM python:3.12-slim
WORKDIR /agent
COPY harness.py providers.py ./
USER 10001
CMD ["python","-B","harness.py"]
