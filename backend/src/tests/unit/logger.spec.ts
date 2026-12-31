import winston from 'winston';
import { Writable } from 'node:stream';
import { formatLogLine } from '../../config/logger';

describe('formatLogLine', () => {
  const lines: string[] = [];
  const logger = winston.createLogger({
    defaultMeta: { service: 'healthcare-api' },
    format: winston.format.combine(
      winston.format.errors({ stack: true }),
      winston.format.printf(formatLogLine)
    ),
    transports: [
      new winston.transports.Stream({
        stream: new Writable({
          write(chunk, _encoding, done) {
            lines.push(String(chunk).trimEnd());
            done();
          },
        }),
      }),
    ],
  });

  beforeEach(() => {
    lines.length = 0;
  });

  it('prints the extra data, so that an audit entry of last resort is not lost', () => {
    logger.error('PHI audit dead-letter write ALSO failed — dumping payload', {
      payload: { actorId: 'user-1', action: 'view_messages' },
      alert: true,
    });

    expect(lines[0]).toContain('"payload":{"actorId":"user-1","action":"view_messages"}');
    expect(lines[0]).toContain('"alert":true');
    expect(lines[0]).not.toContain('healthcare-api');
  });

  it('prints a string that is passed as second argument', () => {
    logger.warn('Token verification failed:', 'jwt expired');
    expect(lines[0]).toMatch(/Token verification failed: jwt expired$/);
  });

  it('prints an error without the SQL and values that Sequelize attaches to it', () => {
    const error = Object.assign(new Error('Data too long'), { sql: "INSERT ... 'Jane Doe'" });

    logger.error('Query failed:', error);
    logger.error('Subscriber crashed', { error });

    expect(lines[0]).toContain('Data too long');
    expect(lines[1]).toContain('Data too long');
    expect(lines.join('\n')).not.toContain('Jane Doe');
  });
});
