const packageName = "men-pack";

const requestJson = async (fetchImpl, url) => {
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) {
    throw new Error(`Request failed for ${url} (${response.status}).`);
  }
  return response.json();
};

export const getNpmDownloadStats = async (fetchImpl = fetch, now = new Date()) => {
  const metadata = await requestJson(fetchImpl, `https://registry.npmjs.org/${packageName}`);
  const created = metadata.time?.created;
  if (typeof created !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(created)) {
    throw new Error(`npm registry did not provide a valid creation date for ${packageName}.`);
  }

  const start = created.slice(0, 10);
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1))
    .toISOString()
    .slice(0, 10);
  if (start > end) {
    throw new Error(`npm package creation date ${start} is after the last complete day ${end}.`);
  }

  const statsUrl = new URL("https://npm-stat.com/api/download-counts");
  statsUrl.searchParams.set("package", packageName);
  statsUrl.searchParams.set("from", start);
  statsUrl.searchParams.set("until", end);
  const response = await requestJson(fetchImpl, statsUrl);
  const dailyDownloads = response[packageName];
  if (!dailyDownloads || typeof dailyDownloads !== "object" || Array.isArray(dailyDownloads)) {
    throw new Error(`npm-stat returned invalid download history for ${packageName}.`);
  }

  const values = Object.values(dailyDownloads);
  if (
    values.length === 0 ||
    values.some((downloads) => !Number.isSafeInteger(downloads) || downloads < 0)
  ) {
    throw new Error(`npm-stat returned invalid daily download counts for ${packageName}.`);
  }

  return {
    package: packageName,
    downloads: values.reduce((total, downloads) => total + downloads, 0),
    start,
    end,
  };
};
