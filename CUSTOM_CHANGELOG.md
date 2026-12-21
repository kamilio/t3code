# Custom changelog

- **CLI integration:** Switched agent actions from injected MCP integration to the built-in T3 CLI.
- **Telemetry removal:** Removed product analytics and disabled relay tracing.
- **Subagent launch limits removed (0.1.17-kamilio.6):** Removed T3’s delegate admission queue, quota holds, and adaptive launch throttling. This release also removes automatically injected browser guidance while keeping browser tools, and describes the scheduler’s availability without recommending its use.
