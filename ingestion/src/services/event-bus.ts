import { EventEmitter } from 'events';

export interface LogEvent {
  type: 'log:received' | 'log:validated' | 'log:processed' | 'log:stored' | 'log:error';
  payload: any;
  timestamp: Date;
}

class EventBus extends EventEmitter {
  private static instance: EventBus;

  private constructor() {
    super();
    this.setMaxListeners(50);
  }

  static getInstance(): EventBus {
    if (!EventBus.instance) {
      EventBus.instance = new EventBus();
    }
    return EventBus.instance;
  }

  emitLog(type: LogEvent['type'], payload: any) {
    const event: LogEvent = {
      type,
      payload,
      timestamp: new Date(),
    };
    this.emit(type, event);
    this.emit('log:*', event); // Wildcard listener for monitoring
    return event;
  }

  onLog(type: LogEvent['type'], handler: (event: LogEvent) => void) {
    this.on(type, handler);
  }

  onAnyLog(handler: (event: LogEvent) => void) {
    this.on('log:*', handler);
  }
}

export const eventBus = EventBus.getInstance();
export default eventBus;
