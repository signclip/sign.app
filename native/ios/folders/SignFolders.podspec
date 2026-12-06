require 'json'
package = JSON.parse(File.read(File.join(__dir__, 'package.json')))
Pod::Spec.new do |s|
  s.name = 'SignFolders'
  s.version = package['version']
  s.summary = package['description']
  s.license = package['license']
  s.homepage = 'https://github.com/signclip/sign.app'
  s.author = package['author']
  s.source = { :git => 'https://github.com/signclip/sign.app.git', :tag => 'folders' }
  s.source_files = 'ios/Sources/**/*.swift'
  s.ios.deployment_target = '14.0'
  s.dependency 'Capacitor'
  s.frameworks = 'UIKit', 'UniformTypeIdentifiers'
  s.swift_version = '5.1'
end
