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
    ganache: {
      url: "http://127.0.0.1:8545",
      chainId: 1337,
    },

    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "",
      accounts: process.env.SEPOLIA_PRIVATE_KEY
        ? [process.env.SEPOLIA_PRIVATE_KEY]
        : [],
      chainId: 11155111,
    },

    optimismSepolia: {
      url: process.env.OPTIMISM_SEPOLIA_RPC_URL || "",
      accounts:
        process.env.OPTIMISM_SEPOLIA_PRIVATE_KEY || process.env.SEPOLIA_PRIVATE_KEY
          ? [process.env.OPTIMISM_SEPOLIA_PRIVATE_KEY || process.env.SEPOLIA_PRIVATE_KEY]
          : [],
      chainId: 11155420,
    },

    baseSepolia: {
      url: process.env.BASE_SEPOLIA_RPC_URL || "",
      accounts:
        process.env.BASE_SEPOLIA_PRIVATE_KEY || process.env.SEPOLIA_PRIVATE_KEY
          ? [process.env.BASE_SEPOLIA_PRIVATE_KEY || process.env.SEPOLIA_PRIVATE_KEY]
          : [],
      chainId: 84532,
    },
  },

  etherscan: {
    apiKey: {
      sepolia: process.env.ETHERSCAN_API_KEY,
    },
  },
};
