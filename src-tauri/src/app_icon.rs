#[cfg(target_os = "macos")]
const LIGHT_ICON_BYTES: &[u8] = include_bytes!("../icons/macos/light/runtime-512.png");
#[cfg(target_os = "macos")]
const DARK_ICON_BYTES: &[u8] = include_bytes!("../icons/macos/dark/runtime-512.png");
#[cfg(target_os = "windows")]
const LIGHT_ICON_BYTES: &[u8] = include_bytes!("../icons/windows/light/runtime-512.png");
#[cfg(target_os = "windows")]
const DARK_ICON_BYTES: &[u8] = include_bytes!("../icons/windows/dark/runtime-512.png");
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
const LIGHT_ICON_BYTES: &[u8] = include_bytes!("../icons/linux/light/runtime-512.png");
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
const DARK_ICON_BYTES: &[u8] = include_bytes!("../icons/linux/dark/runtime-512.png");

#[cfg(target_os = "macos")]
use objc2::MainThreadMarker;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum AppIconMode {
    Light,
    Dark,
}

impl AppIconMode {
    fn parse(value: &str) -> Result<Self, String> {
        match value {
            "light" => Ok(Self::Light),
            "dark" => Ok(Self::Dark),
            _ => Err(format!("Unsupported app icon theme mode: {value}")),
        }
    }

    fn png_bytes(self) -> &'static [u8] {
        match self {
            Self::Light => LIGHT_ICON_BYTES,
            Self::Dark => DARK_ICON_BYTES,
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
struct Rgb {
    red: u8,
    green: u8,
    blue: u8,
}

impl Rgb {
    const fn new(red: u8, green: u8, blue: u8) -> Self {
        Self { red, green, blue }
    }

    fn for_document_root_color(value: Option<&str>, mode: AppIconMode) -> Self {
        let [red, green, blue] =
            crate::workspace_colors::app_icon_rgb(value, mode == AppIconMode::Dark);
        Self::new(red, green, blue)
    }
}

fn is_droplet_pixel(pixel: &[u8]) -> bool {
    let [red, green, blue, alpha] = pixel else {
        return false;
    };
    *alpha > 0
        && *blue > 100
        && u16::from(*blue) * 4 > u16::from(*red) * 5
        && u16::from(*blue) * 6 > u16::from(*green) * 7
}

fn tint_channel(channel: u8, brightness: u8) -> u8 {
    let base = u16::from(channel);
    let value = u16::from(brightness);
    ((base * value + 127) / 255).min(255) as u8
}

fn recolor_icon(image: tauri::image::Image<'_>, accent: Rgb) -> tauri::image::Image<'static> {
    let width = image.width();
    let height = image.height();
    let mut rgba = image.rgba().to_vec();

    for pixel in rgba.as_chunks_mut::<4>().0 {
        if !is_droplet_pixel(pixel) {
            continue;
        }
        let brightness = pixel[0].max(pixel[1]).max(pixel[2]);
        pixel[0] = tint_channel(accent.red, brightness);
        pixel[1] = tint_channel(accent.green, brightness);
        pixel[2] = tint_channel(accent.blue, brightness);
    }

    tauri::image::Image::new_owned(rgba, width, height)
}

fn selected_root_color(list: &crate::document_locations::DocumentLocations) -> Option<&str> {
    let active_path = list.selected_root.as_deref()?;
    list.recent_folders
        .iter()
        .find(|folder| folder.path == active_path)
        .and_then(|folder| folder.color.as_deref())
}

fn document_root_accent_color(mode: AppIconMode) -> Rgb {
    let launch_color = crate::document_root_instance::current_launch()
        .and_then(|launch| launch.document_root_color);
    let registry = crate::document_locations::load_document_locations().ok();
    let document_root_color = launch_color
        .as_deref()
        .or_else(|| registry.as_ref().and_then(selected_root_color));
    Rgb::for_document_root_color(document_root_color, mode)
}

#[cfg(target_os = "macos")]
objc2::extern_class!(
    #[unsafe(super(objc2_app_kit::NSResponder, objc2_foundation::NSObject))]
    #[name = "NSApplication"]
    struct InkApplication;
);

#[cfg(target_os = "macos")]
impl InkApplication {
    objc2::extern_methods!(
        #[unsafe(method(sharedApplication))]
        #[unsafe(method_family = none)]
        fn shared_application(marker: MainThreadMarker) -> objc2::rc::Retained<InkApplication>;

        #[unsafe(method(setApplicationIconImage:))]
        #[unsafe(method_family = none)]
        fn set_ink_application_icon(&self, image: &objc2_app_kit::NSImage);
    );
}

#[cfg(target_os = "macos")]
fn encode_png(image: &tauri::image::Image<'_>) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    let mut encoder = png::Encoder::new(&mut bytes, image.width(), image.height());
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder
        .write_header()
        .map_err(|error| format!("Failed to encode macOS app icon: {error}"))?;
    writer
        .write_image_data(image.rgba())
        .map_err(|error| format!("Failed to encode macOS app icon: {error}"))?;
    drop(writer);
    Ok(bytes)
}

#[cfg(target_os = "macos")]
fn set_native_app_icon(image: tauri::image::Image<'static>) -> Result<(), String> {
    use objc2::AllocAnyThread;
    use objc2_app_kit::NSImage;
    use objc2_foundation::NSData;

    let marker = MainThreadMarker::new()
        .ok_or_else(|| "App icon update must run on the main thread".to_string())?;
    let data = NSData::from_vec(encode_png(&image)?);
    let image = NSImage::initWithData(NSImage::alloc(), &data)
        .ok_or_else(|| "Failed to create macOS app icon image".to_string())?;
    let app = InkApplication::shared_application(marker);
    app.set_ink_application_icon(&image);
    Ok(())
}

#[cfg(not(target_os = "macos"))]
fn set_window_icons(
    app_handle: &tauri::AppHandle,
    image: tauri::image::Image<'static>,
) -> Result<(), String> {
    use tauri::Manager;

    for window in app_handle.webview_windows().into_values() {
        window
            .set_icon(image.clone())
            .map_err(|error| format!("Failed to update window icon: {error}"))?;
    }
    Ok(())
}

pub fn update_app_icon_for_theme(
    app_handle: &tauri::AppHandle,
    theme_mode: &str,
) -> Result<(), String> {
    let mode = AppIconMode::parse(theme_mode)?;
    let source = tauri::image::Image::from_bytes(mode.png_bytes())
        .map_err(|error| format!("Failed to decode app icon: {error}"))?;
    let image = recolor_icon(source, document_root_accent_color(mode));

    #[cfg(target_os = "macos")]
    {
        app_handle
            .run_on_main_thread(move || {
                if let Err(error) = set_native_app_icon(image) {
                    log::warn!("{error}");
                }
            })
            .map_err(|error| format!("Failed to schedule app icon update: {error}"))?;
    }

    #[cfg(not(target_os = "macos"))]
    set_window_icons(app_handle, image)?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{is_droplet_pixel, recolor_icon, selected_root_color, AppIconMode, Rgb};
    use crate::document_locations::{DocumentLocations, RecentFolder};

    #[test]
    fn parses_supported_icon_modes() {
        assert_eq!(AppIconMode::parse("light"), Ok(AppIconMode::Light));
        assert_eq!(AppIconMode::parse("dark"), Ok(AppIconMode::Dark));
    }

    #[test]
    fn rejects_unknown_icon_modes() {
        assert!(AppIconMode::parse("system").is_err());
    }

    #[test]
    fn maps_document_root_colors_to_light_and_dark_interface_accents() {
        assert_eq!(
            Rgb::for_document_root_color(Some("red"), AppIconMode::Light),
            Rgb::new(229, 62, 62)
        );
        assert_eq!(
            Rgb::for_document_root_color(Some("red"), AppIconMode::Dark),
            Rgb::new(255, 138, 134)
        );
        assert_eq!(
            Rgb::for_document_root_color(None, AppIconMode::Light),
            Rgb::new(21, 93, 255)
        );
        assert_eq!(
            Rgb::for_document_root_color(Some("pink"), AppIconMode::Dark),
            Rgb::new(120, 164, 255)
        );
    }

    #[test]
    fn resolves_the_selected_root_color_from_the_registry() {
        let list = DocumentLocations {
            recent_folders: vec![RecentFolder {
                label: "Laputa".to_string(),
                path: "/vaults/laputa".to_string(),
                color: Some("red".to_string()),
                ..Default::default()
            }],
            selected_root: Some("/vaults/laputa".to_string()),
        };

        assert_eq!(selected_root_color(&list), Some("red"));
    }

    #[test]
    fn recolors_blue_droplet_pixels_without_touching_neutral_background_pixels() {
        let source = tauri::image::Image::new(&[21, 93, 255, 255, 21, 25, 35, 255], 2, 1);
        let recolored = recolor_icon(source, Rgb::new(229, 62, 62));

        assert_eq!(&recolored.rgba()[..4], &[229, 62, 62, 255]);
        assert_eq!(&recolored.rgba()[4..], &[21, 25, 35, 255]);
        assert!(is_droplet_pixel(&[21, 93, 255, 255]));
        assert!(!is_droplet_pixel(&[21, 25, 35, 255]));
    }
}
