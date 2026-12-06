module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const { q } = req.query;
  const cleanName = (q || '').trim().replace(/^@/, '');

  if (!cleanName || cleanName.length < 2) {
    return res.status(200).json({ success: true, data: [] });
  }

  try {
    const userMap = new Map();

    // 1. Try exact username + smart prefix/suffix search
    const variants = [
      cleanName,
      cleanName + '1',
      cleanName + '0',
      cleanName + '_',
      cleanName + '123',
      cleanName + 's',
      'Real' + cleanName,
      cleanName + 'Pro'
    ];

    try {
      const exactRes = await fetch('https://users.roblox.com/v1/usernames/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
        },
        body: JSON.stringify({
          usernames: variants,
          excludeBannedUsers: false
        })
      });

      if (exactRes.ok) {
        const exactData = await exactRes.json();
        if (exactData && Array.isArray(exactData.data)) {
          for (const u of exactData.data) {
            if (u && u.id && !userMap.has(u.id)) {
              userMap.set(u.id, {
                id: u.id,
                name: u.name,
                displayName: u.displayName || u.name,
                hasVerifiedBadge: !!u.hasVerifiedBadge
              });
            }
          }
        }
      }
    } catch (e) {
      console.warn('Usernames variant lookup error:', e);
    }

    // 2. Also try official keyword search if available
    try {
      const searchRes = await fetch(`https://users.roblox.com/v1/users/search?keyword=${encodeURIComponent(cleanName)}&limit=10`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          'Accept': 'application/json'
        }
      });
      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (searchData && Array.isArray(searchData.data)) {
          for (const u of searchData.data) {
            if (u && u.id && !userMap.has(u.id)) {
              userMap.set(u.id, {
                id: u.id,
                name: u.name,
                displayName: u.displayName || u.name,
                hasVerifiedBadge: !!u.hasVerifiedBadge
              });
            }
          }
        }
      }
    } catch (e) {
      console.warn('Keyword search error:', e);
    }

    const users = Array.from(userMap.values());
    if (users.length === 0) {
      return res.status(200).json({ success: true, data: [] });
    }

    // 3. Batch fetch real avatar thumbnails from official Roblox Thumbnails API
    const userIds = users.slice(0, 10).map(u => u.id).join(',');
    const avatarMap = {};

    try {
      const thumbRes = await fetch(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userIds}&size=150x150&format=Png&isCircular=false`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
        }
      });
      if (thumbRes.ok) {
        const thumbData = await thumbRes.json();
        if (thumbData && Array.isArray(thumbData.data)) {
          for (const item of thumbData.data) {
            if (item.targetId && item.imageUrl) {
              avatarMap[item.targetId] = item.imageUrl;
            }
          }
        }
      }
    } catch (e) {
      console.warn('Thumbnails batch fetch error:', e);
    }

    // 4. Return clean, formatted results matching the app structure
    const results = users.slice(0, 10).map(u => {
      const directThumb = `https://www.roblox.com/headshot-thumbnail/image?userId=${u.id}&width=150&height=150&format=png`;
      const finalAvatar = avatarMap[u.id] || directThumb;
      return {
        id: u.id,
        username: u.name,
        displayName: u.displayName || u.name,
        hasVerifiedBadge: !!u.hasVerifiedBadge,
        avatarUrl: finalAvatar,
        headshotUrl: finalAvatar,
        fullAvatarUrl: finalAvatar,
        joinedYear: 2022,
        status: 'online'
      };
    });

    // Make sure exact match is placed first
    results.sort((a, b) => {
      if (a.username.toLowerCase() === cleanName.toLowerCase()) return -1;
      if (b.username.toLowerCase() === cleanName.toLowerCase()) return 1;
      return 0;
    });

    return res.status(200).json({ success: true, data: results });
  } catch (error) {
    console.error('Search error:', error);
    return res.status(500).json({ success: false, data: [] });
  }
};
          
