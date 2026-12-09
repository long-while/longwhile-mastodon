const csrfToken = () =>
  document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ??
  '';

export const sameOriginRequest = async (
  method: string,
  url: string,
  body?: unknown,
): Promise<Response> => {
  const response = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRF-Token': csrfToken(),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok)
    throw new Error(`${method} ${url} failed: ${response.status}`);

  return response;
};
