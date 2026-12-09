# Imagem da API do Caixa Central (usada pelo Render).
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
COPY .mvn .mvn
RUN mvn -q -B dependency:go-offline
COPY src src
RUN mvn -q -B -DskipTests package

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /app/target/caixa-central-api-*.jar app.jar
# O plano gratuito tem 512 MB: limita a memória do Java para não ser encerrado.
ENV JAVA_TOOL_OPTIONS="-Xmx320m -XX:+UseSerialGC -XX:MaxMetaspaceSize=128m" \
    SERVER_ADDRESS=0.0.0.0
EXPOSE 8080
USER 1000
ENTRYPOINT ["sh", "-c", "exec java -jar app.jar"]
