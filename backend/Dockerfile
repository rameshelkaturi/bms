# syntax=docker/dockerfile:1
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q -DskipTests package && cp target/*.jar /app.jar

FROM eclipse-temurin:21-jre
RUN groupadd --system tnk && useradd --system --gid tnk --no-create-home tnk
WORKDIR /app
COPY --from=build /app.jar app.jar
# Order attachments are stored here; mount a volume so files survive container rebuilds.
RUN mkdir -p /app/data/attachments && chown -R tnk:tnk /app/data
ENV TNK_ATTACHMENTS_DIR=/app/data/attachments
USER tnk
EXPOSE 8080
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -Duser.timezone=UTC"
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
