const { createServer } = require("node:net");
const { once } = require("node:events");
// Hold both sockets until we have distinct OS-assigned ports.
async function freePorts(count = 2) {
  const servers = [];
  try {
    for (let i = 0; i < count; i++) {
      const server = createServer();
      servers.push(server);
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
    }
    return servers.map((s) => s.address().port);
  } finally {
    await Promise.all(
      servers.map((server) => new Promise((resolve) => server.close(resolve))),
    );
  }
}
module.exports = { freePorts };
