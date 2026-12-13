export const parentProfile = {
  id: 'parent_demo_01',
  name: 'Amina Yusuf',
  email: 'amina.yusuf@example.com',
  phone: '+234 801 234 5678',
};

export const linkedSchools = [
  { id: 'school_nextech', name: 'Nextech International School', shortName: 'Nextech International', adminName: 'Mrs. Grace Okafor' },
  { id: 'school_bright', name: 'Bright Future Academy', shortName: 'Bright Future Academy', adminName: 'Mr. Daniel James' },
  { id: 'school_horizon', name: 'Horizon Model School', shortName: 'Horizon Model', adminName: 'Mrs. Fatima Bello' },
];

export const parentChildren = [
  { id: 'child_01', name: 'Mariam Yusuf', className: 'Primary 4', admissionNumber: 'NXT/2024/018', schoolId: 'school_nextech', schoolName: 'Nextech International School' },
  { id: 'child_02', name: 'Ibrahim Yusuf', className: 'JSS 1', admissionNumber: 'BFA/2023/042', schoolId: 'school_bright', schoolName: 'Bright Future Academy' },
];

export const parentNotifications = [
  { id: 'notice_01', schoolId: 'school_nextech', type: 'urgent', category: 'Fees', title: 'Second-term fees are due', message: 'Please complete Mariam’s outstanding second-term balance before the end of this week.', date: '2026-12-13T08:30:00Z', unread: true },
  { id: 'notice_02', schoolId: 'school_bright', type: 'notice', category: 'Notice', title: 'Updated school closing time', message: 'The school will close at 2:00 PM on Friday due to a staff development meeting.', date: '2026-12-12T11:15:00Z', unread: true },
  { id: 'notice_03', schoolId: 'school_nextech', type: 'event', category: 'Event', title: 'Inter-house sports competition', message: 'Parents are welcome to attend the annual inter-house sports competition next Thursday.', date: '2026-12-11T09:00:00Z', unread: false },
  { id: 'notice_04', schoolId: 'school_horizon', type: 'notice', category: 'Notice', title: 'Holiday reading list', message: 'The holiday reading list is available from the school office.', date: '2026-12-10T13:40:00Z', unread: false },
  { id: 'notice_05', schoolId: 'school_bright', type: 'urgent', category: 'Fees', title: 'Transport payment reminder', message: 'Please review the outstanding transport payment for Ibrahim.', date: '2026-12-09T07:45:00Z', unread: true },
];

export const initialChatMessages = [
  { id: 'message_01', sender: 'admin', text: 'Good morning. Welcome to the school parent support channel. How may I help you today?', createdAt: '2026-12-12T08:20:00Z' },
  { id: 'message_02', sender: 'parent', text: 'Good morning. I would like to confirm the date for the next parents’ meeting.', createdAt: '2026-12-12T08:24:00Z' },
  { id: 'message_03', sender: 'admin', text: 'The meeting is scheduled for Saturday at 10:00 AM. We will share the agenda shortly.', createdAt: '2026-12-12T08:27:00Z' },
];

export const notificationTone = {
  urgent: { border: 'border-l-red-500', icon: 'bg-red-50 text-red-700', label: 'Urgent', dot: 'bg-red-500' },
  notice: { border: 'border-l-blue-500', icon: 'bg-blue-50 text-blue-700', label: 'Notice', dot: 'bg-blue-500' },
  event: { border: 'border-l-emerald-500', icon: 'bg-emerald-50 text-emerald-700', label: 'Event', dot: 'bg-emerald-500' },
};
