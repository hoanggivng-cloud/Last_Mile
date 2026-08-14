// Temporary config used ONLY for local gas measurement.
// Same optimized solc settings as hardhat.config.js, but lets the in-memory
// test network deploy the oversized naive baseline contract.
//   npx hardhat run scripts/measure-gas.js --config hardhat.measure.config.js
require("@nomicfoundation/hardhat-toolbox");

module.exports = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      viaIR: true,
      evmVersion: "paris",
    },
  },
  networks: {
    hardhat: {
      allowUnlimitedContractSize: true,
    },
  },
};
