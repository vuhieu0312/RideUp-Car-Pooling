FROM eclipse-temurin:21-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 rideup \
    && useradd --uid 10001 --gid rideup --no-create-home rideup
WORKDIR /app
COPY --chown=rideup:rideup backend.jar /app/backend.jar
USER rideup
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/backend.jar"]
