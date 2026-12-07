// Local development server. On AWS, lambda.js is used instead.
import { app } from './app.js';

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`task-focuser listening on http://localhost:${port}`));
