// AWS Lambda entry points.
//   api:       behind a Lambda Function URL (free; no API Gateway needed).
//   reminders: triggered by an EventBridge Scheduler rule, e.g. rate(5 minutes).
import serverless from 'serverless-http';
import { app } from './app.js';
import { checkReminders } from './reminders.js';

export const api = serverless(app);

export const reminders = async () => {
  const summary = await checkReminders();
  console.log('reminder check', JSON.stringify(summary));
  return summary;
};
