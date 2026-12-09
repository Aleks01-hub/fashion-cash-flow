// Mostra os endereços deste computador na rede da loja, para abrir o sistema no celular.
import { networkInterfaces } from "node:os";

const port = process.argv[2] ?? "5173";
const privateAddress = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/;
// Placas criadas por máquinas virtuais não levam a lugar nenhum a partir do celular.
const virtualName = /virtual|vbox|vmware|vethernet|wsl|docker|loopback/i;
const virtualMac = /^(0a:00:27|00:50:56|00:0c:29|00:15:5d)/i;

const addresses = Object.entries(networkInterfaces())
  .filter(([name]) => !virtualName.test(name))
  .flatMap(([, list]) => list ?? [])
  .filter(
    (a) =>
      a.family === "IPv4" &&
      !a.internal &&
      privateAddress.test(a.address) &&
      !virtualMac.test(a.mac),
  )
  .map((a) => `http://${a.address}:${port}`);

if (addresses.length === 0) {
  console.log("    No celular: este computador não está em uma rede local no momento.");
} else {
  console.log(`    No celular (mesmo Wi-Fi): ${addresses.join("  ou  ")}`);
}
