import { boot } from './app.js';
import { get, post } from './api.js';
import { esc, $, toast, safe, table, pager, modal, confirmBox, fmt, debounce } from './utils.js';
import { smsInfo, MAX_SMS_CHARS } from './sms.js';
import { naira } from './channels.js';
import { when } from './workflow.js';

const PAGE_SIZE = 10;
const LEVELS = ['Nursery', 'Primary', 'JSS', 'SS'];


// The SMS page: wallet, everything TextFlow tells us, sending, and history.
boot('sms', ['admin'], async (main) => {
  const classes = (await get('/classes')).data;
  let account = null;   // what /sms/account returned
  let estimate = null;  // the last cost estimate for the message being written
  let page = 1;
