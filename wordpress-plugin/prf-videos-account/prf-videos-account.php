<?php
/**
 * Plugin Name: PRF Videos Account
 * Description: Индивидуальные настройки ленты «Личный YouTube» для зарегистрированных пользователей портфолио (скрытые разделы/категории/подкатегории, язык, сортировка, поведение кликнутых роликов, история кликов).
 * Version: 1.0.0
 * Author: portfoliorf.ru
 * License: GPL-2.0-or-later
 */

if (!defined('ABSPATH')) {
	exit;
}

const PRF_VIDEOS_META_SETTINGS = '_prf_videos_settings';
const PRF_VIDEOS_META_CLICKED  = '_prf_videos_clicked';

function prf_videos_default_settings() {
	return array(
		'lang'        => '',
		'sort'        => 'new',
		'clickedMode' => 'end',
		'hideGroups'  => array(),
		'hideCats'    => array(),
		'hideSubs'    => array(),
	);
}

function prf_videos_clean_list($val, $max = 100) {
	if (!is_array($val)) {
		return array();
	}
	$out = array();
	foreach ($val as $v) {
		if (!is_string($v)) {
			continue;
		}
		$v = strtolower(preg_replace('/[^a-z0-9_-]/i', '', $v));
		if ($v !== '' && strlen($v) <= 40 && !in_array($v, $out, true)) {
			$out[] = $v;
		}
		if (count($out) >= $max) {
			break;
		}
	}
	return array_values($out);
}

function prf_videos_get_settings($user_id) {
	$saved = get_user_meta($user_id, PRF_VIDEOS_META_SETTINGS, true);
	$s     = wp_parse_args(is_array($saved) ? $saved : array(), prf_videos_default_settings());
	return array(
		'lang'        => in_array($s['lang'], array('ru', 'en'), true) ? $s['lang'] : '',
		'sort'        => in_array($s['sort'], array('new', 'score', 'top'), true) ? $s['sort'] : 'new',
		'clickedMode' => in_array($s['clickedMode'], array('end', 'hide'), true) ? $s['clickedMode'] : 'end',
		'hideGroups'  => prf_videos_clean_list($s['hideGroups']),
		'hideCats'    => prf_videos_clean_list($s['hideCats']),
		'hideSubs'    => prf_videos_clean_list($s['hideSubs']),
	);
}

function prf_videos_get_clicked($user_id) {
	$c = get_user_meta($user_id, PRF_VIDEOS_META_CLICKED, true);
	if (!is_array($c)) {
		return array();
	}
	return array_values(array_filter(array_map('strval', $c)));
}

add_action('rest_api_init', function () {
	register_rest_route('prf-videos/v1', '/me', array(
		'methods'             => 'GET',
		'callback'            => function () {
			$uid = get_current_user_id();
			return rest_ensure_response(array(
				'loggedIn' => true,
				'settings' => prf_videos_get_settings($uid),
				'clicked'  => prf_videos_get_clicked($uid),
			));
		},
		'permission_callback' => function () {
			return is_user_logged_in();
		},
	));

	register_rest_route('prf-videos/v1', '/settings', array(
		'methods'             => 'POST',
		'callback'            => function (WP_REST_Request $req) {
			$uid = get_current_user_id();
			$p   = $req->get_json_params();
			if (!is_array($p)) {
				$p = array();
			}
			$clean = array(
				'lang'        => (isset($p['lang']) && in_array($p['lang'], array('ru', 'en'), true)) ? $p['lang'] : '',
				'sort'        => (isset($p['sort']) && in_array($p['sort'], array('new', 'score', 'top'), true)) ? $p['sort'] : 'new',
				'clickedMode' => (isset($p['clickedMode']) && in_array($p['clickedMode'], array('end', 'hide'), true)) ? $p['clickedMode'] : 'end',
				'hideGroups'  => prf_videos_clean_list(isset($p['hideGroups']) ? $p['hideGroups'] : array()),
				'hideCats'    => prf_videos_clean_list(isset($p['hideCats']) ? $p['hideCats'] : array()),
				'hideSubs'    => prf_videos_clean_list(isset($p['hideSubs']) ? $p['hideSubs'] : array()),
			);
			update_user_meta($uid, PRF_VIDEOS_META_SETTINGS, $clean);
			return rest_ensure_response(array('ok' => true, 'settings' => $clean));
		},
		'permission_callback' => function () {
			return is_user_logged_in();
		},
	));

	register_rest_route('prf-videos/v1', '/clicked', array(
		'methods'             => 'POST',
		'callback'            => function (WP_REST_Request $req) {
			$uid  = get_current_user_id();
			$p    = $req->get_json_params();
			$list = prf_videos_get_clicked($uid);
			if (!empty($p['clear'])) {
				$list = array();
			} elseif (!empty($p['id']) && is_string($p['id'])) {
				$id = substr(preg_replace('/[^A-Za-z0-9_-]/', '', $p['id']), 0, 20);
				if ($id !== '') {
					if (!in_array($id, $list, true)) {
						$list[] = $id;
					}
					if (count($list) > 1000) {
						$list = array_slice($list, -1000);
					}
				}
			}
			update_user_meta($uid, PRF_VIDEOS_META_CLICKED, $list);
			return rest_ensure_response(array('ok' => true, 'count' => count($list)));
		},
		'permission_callback' => function () {
			return is_user_logged_in();
		},
	));
});

/**
 * Front-end CSS: кнопки .dk-hero-cta на главной — в одну строку (десктоп/планшет),
 * на узких экранах — прежнее поведение (широкие кнопки в столбик, см. тему).
 */
add_action('wp_head', function () {
	?>
<style id="prf-videos-account-css">
.dk-hero-cta .dk-cta{white-space:nowrap}
@media (min-width:981px){
  .dk-hero-cta{flex-wrap:nowrap!important;gap:10px!important;width:max-content;max-width:calc(100vw - 60px)}
  .dk-hero-cta .dk-cta{flex:0 0 auto!important;padding:12px 18px!important;font-size:14px!important}
}
@media (min-width:981px) and (max-width:1279px){
  .dk-hero-cta{gap:8px!important}
  .dk-hero-cta .dk-cta{padding:11px 12px!important;font-size:12.5px!important}
}
@media (min-width:721px) and (max-width:980px){
  .dk-hero-cta{flex-wrap:nowrap!important;gap:8px!important;width:max-content;max-width:calc(100vw - 40px)}
  .dk-hero-cta .dk-cta{flex:0 0 auto!important;padding:11px 14px!important;font-size:13px!important}
}
</style>
	<?php
}, 99);

/**
 * Для залогиненных пользователей печатаем в подвале только boot-данные
 * (nonce + базовый URL REST). Сами настройки и история кликов тянутся из /me,
 * чтобы не попадать в кэш страниц.
 */
add_action('wp_footer', function () {
	if (!is_user_logged_in()) {
		return;
	}
	$boot = array(
		'loggedIn' => true,
		'nonce'    => wp_create_nonce('wp_rest'),
		'rest'     => esc_url_raw(rest_url('prf-videos/v1/')),
	);
	echo '<script id="prf-videos-me">window.PRF_VIDEOS_ME=' . wp_json_encode($boot) . ';</script>' . "\n";
}, 5);
