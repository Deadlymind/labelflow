/**
 * Lets the page draw and answer clicks, then carries on. A timer could do the same, but browsers hold
 * timers back: by 4 ms every time, and by a whole second while another tab is in front.
 */
export const pause = (): Promise<void> =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
