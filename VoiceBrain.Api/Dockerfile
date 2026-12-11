FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY VoiceBrain.Api/VoiceBrain.Api.csproj VoiceBrain.Api/
RUN dotnet restore VoiceBrain.Api/VoiceBrain.Api.csproj
COPY VoiceBrain.Api/ VoiceBrain.Api/
RUN dotnet publish VoiceBrain.Api/VoiceBrain.Api.csproj -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "VoiceBrain.Api.dll"]