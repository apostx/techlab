import type { ServerAnswer, ServerRequest } from './run';
import styles from './HttpExchange.module.css';

const REASONS: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  204: 'No Content',
  302: 'Found',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
};

/** An HTML form sends its fields in the same format as a query string. */
const isForm = (headers: Record<string, string>) => headers['Content-Type'] === 'application/x-www-form-urlencoded';

function requestText(host: string, { method, path, cookies, headers = {}, body }: ServerRequest): string {
  const cookie = Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join('; ');
  return [
    `${method} ${path} HTTP/1.1`,
    `Host: ${host}`,
    ...(cookie ? [`Cookie: ${cookie}`] : []),
    ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`),
    ...(body === undefined ? [] : isForm(headers) ? ['', String(new URLSearchParams(body as Record<string, string>))] : ['Content-Type: application/json', '', JSON.stringify(body, null, 2)]),
  ].join('\n');
}

function responseText({ status, body }: ServerAnswer): string {
  if (status === null) return 'The server never sent an answer.';
  const reason = REASONS[status] ?? '';
  const firstLine = `HTTP/1.1 ${status} ${reason}`.trimEnd();
  if (status === 204) return firstLine;
  let content = body ?? '';
  let type = content.trimStart().startsWith('<') ? 'text/html' : 'text/plain';
  if (content === String(status)) {
    // res.sendStatus() sends the name of the status.
    content = reason || content;
  } else {
    try {
      content = JSON.stringify(JSON.parse(content), null, 2);
      type = 'application/json';
    } catch {
      // Not JSON: shown as it is.
    }
  }
  return `${firstLine}\nContent-Type: ${type}\n\n${content}`;
}

/** Shows one request and its answer as the text that a browser and a server exchange. */
export function HttpExchange({ host, request, answer }: { host: string; request: ServerRequest; answer: ServerAnswer }) {
  const output = [...answer.logs, ...(answer.error ? [answer.error] : [])];
  return (
    <div className={styles.exchange}>
      <div>
        <h3>Request</h3>
        <pre>{requestText(host, request)}</pre>
      </div>
      <div>
        <h3>Response</h3>
        <pre>{responseText(answer)}</pre>
      </div>
      {output.length > 0 && (
        <div className={styles.output}>
          <h3>Server output</h3>
          <pre>{output.join('\n')}</pre>
        </div>
      )}
    </div>
  );
}
