package br.com.caixacentral;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;

/** The screen server forwards /api to the API, so the browser's Origin is the address typed on the phone. */
class NetworkAccessTest extends ApiTestSupport {

    private int loginFrom(String origin) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/auth/login"))
            .header("Content-Type", "application/json")
            .header("Origin", origin)
            .POST(HttpRequest.BodyPublishers.ofString("{\"login\":\"ninguem-na-rede\",\"password\":\"errada\"}"))
            .build();
        return HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.ofString()).statusCode();
    }

    @Test
    void phonesOnTheStoreNetworkReachTheApi() throws Exception {
        assertEquals(401, loginFrom("http://192.168.0.10:5173"));
        assertEquals(401, loginFrom("http://10.0.0.7:5173"));
    }

    @Test
    void anUnchangedListIsNotSentAgain() throws Exception {
        product("Peça repetida", 10, 1);
        HttpRequest.Builder list = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/products"))
            .header("Authorization", "Bearer " + token);
        HttpClient client = HttpClient.newHttpClient();
        String tag = client.send(list.build(), HttpResponse.BodyHandlers.ofString()).headers().firstValue("ETag").orElse("");
        HttpResponse<String> again = client.send(list.header("If-None-Match", tag).build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(304, again.statusCode());
    }

    @Test
    void pagesFromTheInternetAreStillRefused() throws Exception {
        assertEquals(403, loginFrom("https://pagina-qualquer.example"));
    }
}
