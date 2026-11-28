// The test stablecoin as wallets show it (Metaplex token metadata on the mint, JSON served by the app).
export const TUSDC = {
  name: "Siope test USDC",
  symbol: "tUSDC",
  description: "Test USDC on Solana devnet for the Siope prototype. No value.",
} as const;

export const TUSDC_METADATA_PATH = "/token/tusdc.json";
// shortcut: the logo file is added later; until then wallets get a 404 for the image and show a generic icon.
export const TUSDC_IMAGE_PATH = "/token/tusdc.png";

export const tusdcMetadataUri = (appUrl: string) => `${appUrl}${TUSDC_METADATA_PATH}`;

export const tusdcMetadataJson = (appUrl: string) => ({ ...TUSDC, image: `${appUrl}${TUSDC_IMAGE_PATH}` });
