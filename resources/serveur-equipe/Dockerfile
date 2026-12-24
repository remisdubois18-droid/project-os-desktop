# Petit serveur d'équipe de Project OS (D-541). Mode d'emploi : docs/guide/SERVEUR-EQUIPE.md
#   docker build -t project-os-equipe build/serveur-equipe
#   docker run -d --name equipe --restart unless-stopped -p 8743:8743 -v equipe:/donnees -e EQUIPE_ADRESSE=nom-du-serveur project-os-equipe
#   docker exec equipe node /app/serveur.js lien
FROM node:24-slim
WORKDIR /app
COPY serveur.js LICENCES.txt ./
ENV NODE_ENV=production EQUIPE_DONNEES=/donnees
RUN mkdir -p /donnees && chown node:node /donnees
USER node
VOLUME /donnees
EXPOSE 8743
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=60s --timeout=10s --start-period=10s CMD ["node", "/app/serveur.js", "verifier"]
ENTRYPOINT ["node", "/app/serveur.js"]
CMD ["demarrer"]
