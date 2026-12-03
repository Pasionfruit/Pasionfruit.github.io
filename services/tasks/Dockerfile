# The Tasks server as a container: four files, no dependencies. Build context is the repo root
# (see docker-compose.yml); Dockerfile.dockerignore keeps it down to those files.
FROM node:24-alpine

WORKDIR /app
RUN echo '{"type":"module"}' > package.json \
 && mkdir -p /data && chown node:node /data

COPY services/tasks/server.js services/tasks/store.js services/tasks/blocks.js services/tasks/finance.js services/tasks/chores.js services/tasks/food.js services/tasks/recurrence.js services/tasks/people.js services/tasks/splits.js services/tasks/

USER node
ENV HOST=0.0.0.0 PORT=4177 TASKS_FILE=/data/tasks.json
EXPOSE 4177

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4177/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

CMD ["node", "services/tasks/server.js"]
