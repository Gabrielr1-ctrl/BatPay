FROM eclipse-temurin:21-jdk AS build
WORKDIR /workspace
COPY . .
RUN ./controller/batpay/gradlew --no-daemon -p controller/batpay bootJar \
    && mkdir -p /app \
    && find controller/batpay/build/libs -maxdepth 1 -type f -name '*.jar' ! -name '*-plain.jar' -exec cp {} /app/app.jar \;

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/app.jar ./app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]