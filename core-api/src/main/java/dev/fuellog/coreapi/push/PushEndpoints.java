package dev.fuellog.coreapi.push;

import java.net.URI;
import java.util.Locale;

public final class PushEndpoints {

	private PushEndpoints() {
	}

	public static boolean isAllowed(String endpoint) {
		URI uri;
		try {
			uri = URI.create(endpoint);
		}
		catch (IllegalArgumentException e) {
			return false;
		}
		String host = uri.getHost();
		if (!"https".equals(uri.getScheme()) || host == null || uri.getUserInfo() != null || uri.getPort() != -1) {
			return false;
		}
		host = host.toLowerCase(Locale.ROOT);
		return host.equals("web.push.apple.com") || host.endsWith(".push.apple.com")
				|| host.equals("fcm.googleapis.com")
				|| host.equals("updates.push.services.mozilla.com")
				|| host.endsWith(".notify.windows.com");
	}

}
