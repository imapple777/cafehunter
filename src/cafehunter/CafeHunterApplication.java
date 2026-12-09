package cafehunter;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

public class CafeHunterApplication {
    private static final Path WEB_ROOT = Path.of("web");
    private static final Map<String, Resource> ROUTES = Map.ofEntries(
        Map.entry("/", new Resource("index.html", "text/html")),
        Map.entry("/login/store", new Resource("store-login.html", "text/html")),
        Map.entry("/login/customer", new Resource("customer-login.html", "text/html")),
        Map.entry("/store", new Resource("store-dashboard.html", "text/html")),
        Map.entry("/store-dashboard.css", new Resource("store-dashboard.css", "text/css")),
        Map.entry("/store-dashboard.js", new Resource("store-dashboard.js", "text/javascript")),
        Map.entry("/customer", new Resource("customer.html", "text/html")),
        Map.entry("/customer.css", new Resource("customer.css", "text/css")),
        Map.entry("/customer.js", new Resource("customer.js", "text/javascript")),
        Map.entry("/demo-data.js", new Resource("demo-data.js", "text/javascript")),
        Map.entry("/cafe-catalog.js", new Resource("cafe-catalog.js", "text/javascript")),
        Map.entry("/demo-reset.js", new Resource("demo-reset.js", "text/javascript")),
        Map.entry("/store-select.js", new Resource("store-select.js", "text/javascript")),
        Map.entry("/styles.css", new Resource("styles.css", "text/css")),
        Map.entry("/login-preview.js", new Resource("login-preview.js", "text/javascript"))
    );

    public static void main(String[] args) throws IOException {
        if (!Files.isRegularFile(WEB_ROOT.resolve("index.html"))) {
            throw new IOException("Open the CafeHunter project folder before running Java.");
        }

        int port = args.length == 0 ? 8080 : Integer.parseInt(args[0]);
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.createContext("/", CafeHunterApplication::serve);
        server.start();
        System.out.println("Café Hunter: http://127.0.0.1:" + server.getAddress().getPort());
    }

    private static void serve(HttpExchange exchange) throws IOException {
        try (exchange) {
            if (!"GET".equals(exchange.getRequestMethod())) {
                exchange.getResponseHeaders().set("Allow", "GET");
                respond(exchange, 405, "text/plain", "此頁面只提供瀏覽。".getBytes(StandardCharsets.UTF_8));
                return;
            }

            Resource resource = ROUTES.get(exchange.getRequestURI().getPath());
            if (resource == null) {
                respond(exchange, 404, "text/plain", "找不到此頁面。".getBytes(StandardCharsets.UTF_8));
                return;
            }

            respond(exchange, 200, resource.contentType(), Files.readAllBytes(WEB_ROOT.resolve(resource.filename())));
        }
    }

    private static void respond(HttpExchange exchange, int status, String contentType, byte[] body)
        throws IOException {
        exchange.getResponseHeaders().set("Content-Type", contentType + "; charset=UTF-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, body.length);
        exchange.getResponseBody().write(body);
    }

    private record Resource(String filename, String contentType) {}
}
