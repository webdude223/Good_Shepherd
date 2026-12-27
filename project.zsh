export PATH="/Applications/Docker.app/Contents/Resources/bin:$HOME/.docker/bin:$PATH"
umask 077

desktop_ready() { docker --context desktop-linux info >/dev/null 2>&1; }
project_compose() {
  if docker --context desktop-linux compose version >/dev/null 2>&1; then
    docker --context desktop-linux compose -f compose.yaml --env-file .env "$@"
  else
    DOCKER_CONTEXT=desktop-linux /Applications/Docker.app/Contents/Resources/cli-plugins/docker-compose -f compose.yaml --env-file .env "$@"
  fi
}

project_lock() {
  zmodload zsh/system
  : >> .project.lock
  zsystem flock -t 0 -f project_fd .project.lock || {
    print -u2 'Another launcher is busy. During a DNS trial press Return to roll back, then try again.'
    exit 1
  }
}
