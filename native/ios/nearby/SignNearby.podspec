require 'json'
package = JSON.parse(File.read(File.join(__dir__, 'package.json')))
Pod::Spec.new do |s|
  s.name = 'SignNearby'
  s.version = package['version']
  s.summary = package['description']
  s.license = package['license']
  s.homepage = 'https://github.com/signclip/sign.app'
  s.author = package['author']
  s.source = { :git => 'https://github.com/signclip/sign.app.git', :tag => 'nearby' }
  s.source_files = 'ios/Sources/**/*.swift'
  s.ios.deployment_target = '14.0'
  s.dependency 'Capacitor'
  s.frameworks = 'CoreBluetooth', 'Network', 'NetworkExtension'
  s.weak_frameworks = 'CoreNFC'
  s.swift_version = '5.1'
end
