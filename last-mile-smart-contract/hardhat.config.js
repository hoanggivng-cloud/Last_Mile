require("dotenv/config");
require("solidity-coverage");
require("@nomicfoundation/hardhat-toolbox");

module.exports = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
      viaIR: true,
      evmVersion: "paris",
    },
  },

  gasReporter: {
    enabled: true,
    currency: "USD",
    showTimeSpent: true,
    showMethodSig: true,
  },

  networks: {
    // `hardhat`: mang in-process mac dinh, dung boi `npx hardhat test`/`coverage`/`run`
    // (khong --network) VA boi `npx hardhat node` (node do cung chay tren cung config nay).
    // allowUnlimitedContractSize CHI co hieu luc o day - day la co che rieng cua Hardhat
    // Network de bo qua gioi han EIP-170 (24,576 bytes) luc TEST/DO GAS local, giup
    // DeliveryContractBaseline.sol (co tinh chua toi uu, dung de so sanh gas) deploy va
    // chay duoc du kich thuoc vuot gioi han. TUYET DOI KHONG suy ra tu day rang baseline
    // deploy duoc len Sepolia/mainnet - cac network that ben duoi (sepolia,
    // optimismSepolia, baseSepolia) khong co co che nay va se revert dung theo EIP-170
    // that su, giong nhu mang Ethereum that.
    hardhat: {
      allowUnlimitedContractSize: true,
    },

    // Ganache ngung phat trien tu 02/2024. Dung mang `hardhat` o tren cho unit test,
    // hoac `localNode` de tro toi mot node BEN NGOAI (Hardhat `npx hardhat node` hoac
    // Anvil `anvil`, deu lang nghe tren cong 8545). Neu la Anvil, allowUnlimitedContractSize
    // o tren KHONG ap dung - phai tu bat co che tuong duong cua Anvil rieng
    // (`anvil --code-size-limit <bytes>`).
    localNode: {
      url: "http://127.0.0.1:8545",
      chainId: 31337,
    },

    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "",
      accounts: process.env.SEPOLIA_PRIVATE_KEY
        ? [process.env.SEPOLIA_PRIVATE_KEY]
        : [],
      chainId: 11155111,
      timeout: Number(process.env.RPC_TIMEOUT_MS || "120000"),
    },

    optimismSepolia: {
      url: process.env.OPTIMISM_SEPOLIA_RPC_URL || "",
      accounts:
        process.env.OPTIMISM_SEPOLIA_PRIVATE_KEY || process.env.SEPOLIA_PRIVATE_KEY
          ? [process.env.OPTIMISM_SEPOLIA_PRIVATE_KEY || process.env.SEPOLIA_PRIVATE_KEY]
          : [],
      chainId: 11155420,
      timeout: Number(process.env.RPC_TIMEOUT_MS || "120000"),
    },

    baseSepolia: {
      url: process.env.BASE_SEPOLIA_RPC_URL || "",
      accounts:
        process.env.BASE_SEPOLIA_PRIVATE_KEY || process.env.SEPOLIA_PRIVATE_KEY
          ? [process.env.BASE_SEPOLIA_PRIVATE_KEY || process.env.SEPOLIA_PRIVATE_KEY]
          : [],
      chainId: 84532,
      timeout: Number(process.env.RPC_TIMEOUT_MS || "120000"),
    },
  },

  // Etherscan API V2: mot key dung chung cho moi chain (V1 theo tung network da ngung).
  etherscan: {
    apiKey: process.env.ETHERSCAN_API_KEY,
  },
};
