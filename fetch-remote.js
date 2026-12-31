const https = require('https');

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data
        });
      });
    }).on('error', reject);
  });
}

async function main() {
  try {
    console.log("Fetching 2027 cached data...");
    const res2027 = await get('https://comate.wpsgo.com/s/Ody4imQ5yeXM/api/dbsheet-data?year=2027');
    console.log("2027 Status:", res2027.statusCode);
    console.log("2027 Headers:", JSON.stringify(res2027.headers, null, 2));
    if (res2027.statusCode === 200) {
      const data = JSON.parse(res2027.body);
      const reqCount = data.requirements?.data?.records?.length || 0;
      const milCount = data.milestones?.data?.records?.length || 0;
      const riskCount = data.risks?.data?.records?.length || 0;
      console.log(`2027 Data Summary: requirements=${reqCount}, milestones=${milCount}, risks=${riskCount}`);
      if (reqCount > 0) {
        console.log("Sample requirement:", JSON.stringify(data.requirements.data.records[0], null, 2));
      }
    } else {
      console.log("Response Body:", res2027.body);
    }

    console.log("\nFetching 2026 cached data...");
    const res2026 = await get('https://comate.wpsgo.com/s/Ody4imQ5yeXM/api/dbsheet-data?year=2026');
    console.log("2026 Status:", res2026.statusCode);
    if (res2026.statusCode === 200) {
      const data = JSON.parse(res2026.body);
      const reqCount = data.requirements?.data?.records?.length || 0;
      console.log(`2026 Data Summary: requirements=${reqCount}`);
    } else {
      console.log("Response Body:", res2026.body);
    }
  } catch (err) {
    console.error("Error:", err);
  }
}

main();
