/*
 * Runtime configuration (loaded before the app bundle, so it can be changed
 * on the deployed site without rebuilding).
 *
 * apiBase: public URL of the Cloudflare Worker in /worker.
 * Local development automatically uses http://localhost:8787 instead.
 */
window.SKYTEAM_CONFIG = {
  apiBase: "https://skyteam-api.parsasam.ir",
};
