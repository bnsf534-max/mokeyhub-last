module.exports = async function handler(req, res) {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const { username } = req.query;
  const cleanName = (username || '').trim().replace(/^@/, '');

  if (!cleanName) {
    return res.status(400).json({ success: false, message: 'Username is required' });
  }

  try {
    // 1. Fetch user ID and details from official Roblox API
    const userRes = await fetch('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      },
      body: JSON.stringify({
        usernames: [cleanName],
        excludeBannedUsers: true
      })
    });

    const userData = await userRes.json();
    if (!userData.data || userData.data.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found on Roblox' });
    }

    const user = userData.data[0];
    const userId = user.id;

    // 2. Fetch avatar thumbnail
    let headshotUrl = `https://www.roblox.com/headshot-thumbnail/image?userId=${userId}&width=150&height=150&format=png`;
    let fullAvatarUrl = headshotUrl;

    try {
      const thumbRes = await fetch(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png&isCircular=false`, {
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const thumbData = await thumbRes.json();
      if (thumbData.data && thumbData.data.length > 0 && thumbData.data[0].imageUrl) {
        headshotUrl = thumbData.data[0].imageUrl;
        fullAvatarUrl = thumbData.data[0].imageUrl;
      }
    } catch (e) {
      console.warn('Thumbnail fetch warning:', e);
    }

    return res.status(200).json({
      success: true,
      id: userId,
      username: user.name,
      displayName: user.displayName || user.name,
      hasVerifiedBadge: !!user.hasVerifiedBadge,
      headshotUrl: headshotUrl,
      avatarUrl: headshotUrl,
      fullAvatarUrl: fullAvatarUrl,
      description: `Official Roblox player @${user.name}`,
      joinedYear: 2022,
      status: 'online'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Error fetching user'
    });
  }
};
