/**
 * Cấu hình kết nối tới Web App của Google Apps Script
 * Thay GAS_WEB_APP_URL bằng URL sau khi Deploy Apps Script dưới dạng Web App
 */
const APP_CONFIG = {
  GAS_WEB_APP_URL: 'https://script.google.com/macros/s/AKfycbw5cUqgUh8n0-lpsUnmWVb_Xy023ZHmKl3sKlAOsow7pVdNNzCPfE_8gEotAKGgmxmT/exec',
  STORAGE_KEYS: {
    SESSION_TOKEN: 'myplan_session_token',
    REMEMBER_CRED: 'myplan_remember_7d'
  },
  REMEMBER_DAYS: 7
};