fn main() {
    // `option_env!` bakes these in at compile time, so cargo must rebuild when
    // they change between builds: the sign-in host and a self-hosted platform's
    // domain (src/lib.rs).
    println!("cargo:rerun-if-env-changed=NEXT_PUBLIC_AUTH_URL");
    println!("cargo:rerun-if-env-changed=NEXT_PUBLIC_PLATFORM_BASE_DOMAIN");
    tauri_build::build()
}
